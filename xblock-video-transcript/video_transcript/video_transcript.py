"""
Video Transcript XBlock
=======================
Displays a video with an auto-generated, time-synced transcript panel.

- Instructor pastes a video URL in Studio (YouTube or direct MP4).
- On first student view, the XBlock calls a self-hosted Whisper service
  to transcribe the audio, then LibreTranslate to translate into target
  languages. Results are cached so subsequent students get instant responses.
- Students see a Video.js player alongside a scrolling, highlighted
  transcript panel. Clicking a cue seeks the video; switching language
  replaces the transcript panel content.
"""

import hashlib
import json
import logging
import os
import requests

from django.core.cache import cache

import pkg_resources
from web_fragments.fragment import Fragment
from xblock.core import XBlock
from xblock.fields import Scope, String
from xblockutils.resources import ResourceLoader

log = logging.getLogger(__name__)
loader = ResourceLoader(__name__)

# ── Service endpoints (Docker internal hostnames) ──────────────────────────
WHISPER_URL      = os.environ.get('WHISPER_URL',      'http://whisper:9000')
LIBRETRANSLATE_URL = os.environ.get('LIBRETRANSLATE_URL', 'http://libretranslate:5000')

# Languages offered in the UI (ISO 639-1 codes supported by LibreTranslate)
SUPPORTED_LANGS = [
    ('en', 'English (Original)'),
    ('es', 'Spanish'),
    ('fr', 'French'),
    ('de', 'German'),
    ('pt', 'Portuguese'),
    ('it', 'Italian'),
    ('nl', 'Dutch'),
    ('ru', 'Russian'),
    ('uk', 'Ukrainian'),
    ('pl', 'Polish'),
    ('ar', 'Arabic'),
    ('zh', 'Chinese (Simplified)'),
    ('ja', 'Japanese'),
    ('ko', 'Korean'),
    ('id', 'Indonesian'),
    ('tr', 'Turkish'),
    ('hi', 'Hindi'),
    ('vi', 'Vietnamese'),
]


@XBlock.needs('user')
class VideoTranscriptXBlock(XBlock):
    """
    XBlock: Video player with auto-generated, multi-language transcript panel.
    """

    display_name = String(
        display_name='Display Name',
        default='Video with Transcript',
        scope=Scope.settings,
    )

    video_url = String(
        display_name='Video URL',
        help='YouTube URL or direct MP4 link.',
        default='',
        scope=Scope.settings,
    )

    # ── Views ──────────────────────────────────────────────────────────────

    def student_view(self, context=None):
        html = loader.render_django_template(
            'static/html/video_transcript.html',
            {
                'video_url':  self.video_url,
                'langs':      SUPPORTED_LANGS,
                'handler_url': self.runtime.handler_url(self, 'get_transcript'),
            },
        )
        frag = Fragment(html)
        # CSS
        frag.add_css(self.resource_string('static/css/video_transcript.css'))
        frag.add_css_url(
            'https://vjs.zencdn.net/8.6.1/video-js.css'
        )
        frag.add_javascript(self.resource_string('static/js/video_transcript.js'))
        frag.initialize_js('VideoTranscriptXBlock')
        return frag

    def studio_view(self, context=None):
        html = loader.render_django_template(
            'static/html/studio_edit.html',
            {'video_url': self.video_url, 'display_name': self.display_name},
        )
        frag = Fragment(html)
        frag.add_javascript(self.resource_string('static/js/studio_edit.js'))
        frag.initialize_js('VideoTranscriptStudioEdit')
        return frag

    # ── Handlers ───────────────────────────────────────────────────────────

    @XBlock.json_handler
    def studio_submit(self, data, suffix=''):
        """Save Studio form data."""
        self.display_name = data.get('display_name', self.display_name)
        self.video_url    = data.get('video_url', self.video_url)
        return {'result': 'success'}

    @XBlock.handler
    def get_transcript(self, request, suffix=''):
        """
        Return the SRT transcript for the requested language.
        Generates English transcript via Whisper on first call,
        translates via LibreTranslate for other languages.
        All results are cached by (url_hash, lang).
        """
        from django.http import JsonResponse, HttpResponseServerError

        lang     = request.GET.get('lang', 'en')
        url_hash = hashlib.md5(self.video_url.encode()).hexdigest()
        cache_key = f'vt_srt_{url_hash}_{lang}'

        cached = cache.get(cache_key)
        if cached:
            return JsonResponse({'srt': cached, 'lang': lang})

        # ── Step 1: Get English SRT (via Whisper) ──────────────────────────
        en_key = f'vt_srt_{url_hash}_en'
        en_srt = cache.get(en_key)

        if not en_srt:
            try:
                en_srt = self._transcribe_with_whisper(self.video_url)
                cache.set(en_key, en_srt, timeout=None)
            except Exception as exc:
                log.exception('Whisper transcription failed: %s', exc)
                return HttpResponseServerError(
                    json.dumps({'error': 'Transcription failed. Is the Whisper service running?'}),
                    content_type='application/json',
                )

        if lang == 'en':
            return JsonResponse({'srt': en_srt, 'lang': 'en'})

        # ── Step 2: Translate SRT via LibreTranslate ───────────────────────
        try:
            translated_srt = self._translate_srt(en_srt, target_lang=lang)
            cache.set(cache_key, translated_srt, timeout=None)
            return JsonResponse({'srt': translated_srt, 'lang': lang})
        except Exception as exc:
            log.exception('LibreTranslate failed: %s', exc)
            # Fall back to English on translation failure
            return JsonResponse({'srt': en_srt, 'lang': 'en', 'warning': 'Translation unavailable, showing English.'})

    # ── Private helpers ────────────────────────────────────────────────────

    def _transcribe_with_whisper(self, video_url):
        """
        Pass the video URL directly to the Whisper ASR webservice.
        Whisper handles downloading the audio itself — no yt-dlp needed
        in the LMS container, which avoids urllib3 version conflicts.
        Returns an SRT string.
        """
        resp = requests.post(
            f'{WHISPER_URL}/asr',
            params={
                'output':   'srt',
                'language': 'en',
                'url':      video_url,
            },
            timeout=300,
        )
        resp.raise_for_status()
        return resp.text

    def _translate_srt(self, srt_text, target_lang):
        """
        Translate only the text lines in an SRT file via LibreTranslate.
        Preserves all timestamp lines and sequence numbers.
        Returns translated SRT string.
        """
        lines   = srt_text.splitlines()
        out     = []
        batch_text  = []
        batch_idx   = []

        for i, line in enumerate(lines):
            stripped = line.strip()
            # Skip sequence numbers, timestamps, and blank lines
            if stripped.isdigit() or '-->' in stripped or stripped == '':
                out.append(line)
            else:
                batch_text.append(stripped)
                batch_idx.append(len(out))
                out.append(None)  # placeholder

        if not batch_text:
            return srt_text

        # Translate all text lines in a single API call
        resp = requests.post(
            f'{LIBRETRANSLATE_URL}/translate',
            json={
                'q':      batch_text,
                'source': 'en',
                'target': target_lang,
                'format': 'text',
            },
            timeout=60,
        )
        resp.raise_for_status()
        translated = resp.json().get('translatedText', batch_text)

        # If API returns a single string instead of list, split by newlines
        if isinstance(translated, str):
            translated = translated.split('\n')

        for idx, text in zip(batch_idx, translated):
            out[idx] = text

        return '\n'.join(line or '' for line in out)

    # ── Utilities ──────────────────────────────────────────────────────────

    def resource_string(self, path):
        return pkg_resources.resource_string(__name__, path).decode('utf-8')

    @staticmethod
    def workbench_scenarios():
        return [
            ('Video Transcript XBlock', '<video_transcript/>'),
        ]
