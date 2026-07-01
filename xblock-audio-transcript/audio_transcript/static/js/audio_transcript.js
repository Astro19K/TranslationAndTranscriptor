function AudioTranscriptXBlock(runtime, element) {

    // ── Nuke ALL googtrans cookies at every domain level ───────────
    // Google Translate writes its own googtrans cookie when triggered,
    // so we must clear it at path /, current hostname, and the root domain.
    function clearTranslateCookies() {
        var past = 'expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/';
        var host = location.hostname;
        // e.g. www.myopenedx.com → myopenedx.com
        var parts = host.split('.');
        var root  = parts.length > 2 ? parts.slice(-2).join('.') : host;

        document.cookie = 'googtrans=; ' + past;
        document.cookie = 'googtrans=; ' + past + '; domain=' + host;
        document.cookie = 'googtrans=; ' + past + '; domain=.' + host;
        document.cookie = 'googtrans=; ' + past + '; domain=' + root;
        document.cookie = 'googtrans=; ' + past + '; domain=.' + root;
    }
    clearTranslateCookies();

    // ── DOM References ──────────────────────────────────────────
    var playBtn       = document.getElementById('ai-reader-play');
    var pauseBtn      = document.getElementById('ai-reader-pause');
    var stopBtn       = document.getElementById('ai-reader-stop');
    var playLabel     = document.getElementById('ai-play-label');
    var progressLabel = document.getElementById('ai-progress-label');
    var settingsToggle= document.getElementById('ai-settings-toggle');
    var settingsPanel = document.getElementById('ai-settings-panel');
    var speedSlider   = document.getElementById('ai-speed');
    var pitchSlider   = document.getElementById('ai-pitch');
    var speedVal      = document.getElementById('ai-speed-val');
    var pitchVal      = document.getElementById('ai-pitch-val');
    var voiceSelect   = document.getElementById('ai-voice-select');
    var langSelect    = document.getElementById('ai-lang-select');

    // ── State ────────────────────────────────────────────────────
    var synth       = window.speechSynthesis;
    var isPlaying   = false;
    var isPaused    = false;
    var readables   = [];
    var currentIdx  = 0;
    var currentLang = 'en'; // tracks the active language for TTS

    // ── Smart Text Selector ─────────────────────────────────────
    // Scope reading to the Open edX unit content container only.
    // This prevents reading navigation, headers, footers, etc.
    var UNIT_SCOPE        = '.vert-mod, .xblock-student_view-vertical, .unit-content, .course-content';
    var READABLE_SELECTOR = 'h1, h2, h3, h4, p, li, blockquote';
    var SKIP_CLASSES      = [
        // Widget itself
        'ai-reader-widget',
        // Open edX navigation elements
        'sequence-nav',
        'sequence-list',
        'nav-item',
        'breadcrumbs',
        'course-tabs',
        'course-header',
        'nav-accordion',
        'unit-navigation',
        'bookmark-button',
        'course-index',
        'courseware-results',
        // Generic
        'skip-reader',
        'xblock-student_view-audio_transcript'
    ];

    function shouldSkip(el) {
        if (el.closest('.ai-reader-widget')) return true;
        if (['BUTTON', 'A', 'INPUT', 'SELECT'].indexOf(el.tagName) > -1) return true;
        for (var i = 0; i < SKIP_CLASSES.length; i++) {
            if (el.closest('.' + SKIP_CLASSES[i])) return true;
        }
        return false;
    }

    function gatherReadables() {
        var scopeEl = document.querySelector(UNIT_SCOPE);
        var root    = scopeEl || document;
        var all     = root.querySelectorAll(READABLE_SELECTOR);
        readables   = [];
        all.forEach(function(el) {
            if (!shouldSkip(el) && el.innerText.trim().length > 0) {
                readables.push(el);
            }
        });
    }

    // ── Progress ─────────────────────────────────────────────────
    function updateProgress() {
        if (readables.length === 0) {
            progressLabel.textContent = 'Ready';
        } else {
            progressLabel.textContent = 'Reading ' + (currentIdx + 1) + ' of ' + readables.length;
        }
    }

    function clearProgress() {
        progressLabel.textContent = 'Ready';
    }

    // ── Highlight ─────────────────────────────────────────────────
    function clearHighlight() {
        readables.forEach(function(el) { el.classList.remove('ai-reader-highlight'); });
    }

    // ── TTS Core ─────────────────────────────────────────────────
    function readNext() {
        if (currentIdx >= readables.length) {
            stopReading();
            return;
        }

        var el   = readables[currentIdx];
        var text = el.innerText.trim();

        if (!text) {
            currentIdx++;
            readNext();
            return;
        }

        clearHighlight();
        el.classList.add('ai-reader-highlight');
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        updateProgress();

        var utterance  = new SpeechSynthesisUtterance(text);
        utterance.rate = parseFloat(speedSlider.value);
        utterance.pitch= parseFloat(pitchSlider.value);

        // Use the tracked language (set by user's dropdown selection).
        // This is reliable for non-Latin scripts (Chinese, Japanese, Russian, etc.)
        // because document.documentElement.lang is NOT reliably updated by Google Translate.
        utterance.lang = currentLang;

        // Use manually selected voice if set (overrides auto-lang)
        var voices = synth.getVoices();
        var selectedVoice = voiceSelect.value;
        if (selectedVoice) {
            var match = voices.find(function(v) { return v.name === selectedVoice; });
            if (match) { utterance.voice = match; utterance.lang = match.lang; }
        }

        // Natural pause after headings
        var isHeading = /^H[1-4]$/.test(el.tagName);
        utterance.onend = function() {
            if (!isPaused) {
                currentIdx++;
                if (isHeading) {
                    setTimeout(readNext, 400);
                } else {
                    readNext();
                }
            }
        };

        synth.speak(utterance);
    }

    function stopReading() {
        synth.cancel();
        clearHighlight();
        isPlaying  = false;
        isPaused   = false;
        currentIdx = 0;
        playBtn.classList.remove('reading');
        playLabel.textContent = 'Read Aloud';
        clearProgress();
    }

    // ── Button Handlers ──────────────────────────────────────────
    playBtn.addEventListener('click', function() {
        if (!synth) { alert('Text-to-Speech is not supported in this browser.'); return; }

        if (isPlaying && isPaused) {
            synth.resume();
            isPaused = false;
            playBtn.classList.add('reading');
            playLabel.textContent = 'Reading...';
        } else if (!isPlaying) {
            gatherReadables();
            if (readables.length === 0) {
                alert('No readable text found on this page.');
                return;
            }
            isPlaying  = true;
            isPaused   = false;
            currentIdx = 0;
            playBtn.classList.add('reading');
            playLabel.textContent = 'Reading...';
            readNext();
        }
    });

    pauseBtn.addEventListener('click', function() {
        if (isPlaying && !isPaused) {
            synth.pause();
            isPaused = true;
            playBtn.classList.remove('reading');
            playLabel.textContent = 'Resume';
        }
    });

    stopBtn.addEventListener('click', function() {
        stopReading();
    });

    // ── Settings Toggle ──────────────────────────────────────────
    settingsToggle.addEventListener('click', function() {
        settingsToggle.classList.toggle('active');
        settingsPanel.classList.toggle('open');
    });

    // ── Slider Live Update ───────────────────────────────────────
    speedSlider.addEventListener('input', function() {
        speedVal.textContent = parseFloat(this.value).toFixed(1) + 'x';
    });
    pitchSlider.addEventListener('input', function() {
        pitchVal.textContent = parseFloat(this.value).toFixed(1);
    });

    // ── Populate Voice List ──────────────────────────────────────
    function populateVoices() {
        var voices = synth.getVoices();
        voiceSelect.innerHTML = '<option value="">Default</option>';
        voices.forEach(function(v) {
            var opt = document.createElement('option');
            opt.value = v.name;
            opt.textContent = v.name + ' (' + v.lang + ')';
            voiceSelect.appendChild(opt);
        });
    }
    populateVoices();
    if (synth.onvoiceschanged !== undefined) {
        synth.onvoiceschanged = populateVoices;
    }

    // ── Language Picker → Google Translate ──────────────────────
    // We drive Google Translate by manipulating its hidden combo box.
    // sessionStorage persists the choice across units in the same tab,
    // but resets when the tab is closed. No cookies, no global bleed.

    function applyLanguage(langCode) {
        if (!langCode || langCode === 'en') return;
        var attempts = 0;
        var interval = setInterval(function() {
            var combo = document.querySelector('.goog-te-combo');
            if (combo) {
                combo.value = langCode;
                combo.dispatchEvent(new Event('change'));
                clearInterval(interval);
            } else if (++attempts > 30) {
                clearInterval(interval);
            }
        }, 200);
    }

    // Restore language from previous unit navigation in this tab
    (function() {
        var saved = sessionStorage.getItem('ai_reader_lang');
        if (saved && saved !== 'en') {
            currentLang = saved;         // set TTS language immediately
            langSelect.value = saved;
            setTimeout(function() { applyLanguage(saved); }, 1500);
        }
    })();

    langSelect.addEventListener('change', function() {
        var langCode = this.value;
        if (langCode === '') return;

        // Never run inside Studio CMS
        if (window.location.hostname.indexOf('studio') !== -1) return;

        if (langCode === 'en') {
            currentLang = 'en';
            sessionStorage.removeItem('ai_reader_lang');
            clearTranslateCookies();
            location.reload();
            return;
        }

        // Save to sessionStorage so next unit auto-applies this language
        currentLang = langCode;          // update TTS language immediately
        sessionStorage.setItem('ai_reader_lang', langCode);
        applyLanguage(langCode);
    });

    // ── Cleanup ──────────────────────────────────────────────────
    window.addEventListener('beforeunload', function() { synth.cancel(); });
}
