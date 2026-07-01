function AudioTranscriptXBlock(runtime, element) {

    // ── Helper: scoped selector (prevents DOM collision with other XBlock instances) ──
    // All UI references use element.querySelector('[data-ai-id="..."]') rather than
    // document.getElementById(), so each XBlock instance is fully self-contained.
    function q(id) { return element.querySelector('[data-ai-id="' + id + '"]'); }

    // ── DOM References ───────────────────────────────────────────────────────────────
    var notSupportedBanner = q('not-supported');
    var playBtn            = q('btn-play');
    var pauseBtn           = q('btn-pause');
    var stopBtn            = q('btn-stop');
    var playLabel          = q('play-label');
    var progressLabel      = q('progress-label');
    var settingsToggle     = q('settings-toggle');
    var settingsPanel      = q('settings-panel');
    var speedSlider        = q('speed');
    var pitchSlider        = q('pitch');
    var speedVal           = q('speed-val');
    var pitchVal           = q('pitch-val');
    var voiceSelect        = q('voice-select');
    var langSelect         = q('lang-select');

    // ── TTS Availability Check ───────────────────────────────────────────────────────
    var synth = window.speechSynthesis;
    if (!synth) {
        notSupportedBanner.style.display = 'flex';
        playBtn.disabled  = true;
        pauseBtn.disabled = true;
        stopBtn.disabled  = true;
        return; // Exit early — nothing to wire up
    }

    // ── State ─────────────────────────────────────────────────────────────────────────
    var isPlaying      = false;
    var isPaused       = false;
    var readables      = [];
    var currentIdx     = 0;
    var lastStoppedIdx = 0;         // remembers stop position for optional resume
    var currentLang    = 'en';      // tracks active language for TTS
    var heartbeatTimer = null;      // Chrome 15s TTS cutoff workaround

    // ── Google Translate Cookie Cleanup ───────────────────────────────────────────────
    // Nuke ALL googtrans cookies at every domain level to prevent stale translations
    // bleeding from one session to another.
    function clearTranslateCookies() {
        var past  = 'expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/';
        var host  = location.hostname;
        var parts = host.split('.');
        var root  = parts.length > 2 ? parts.slice(-2).join('.') : host;

        document.cookie = 'googtrans=; ' + past;
        document.cookie = 'googtrans=; ' + past + '; domain=' + host;
        document.cookie = 'googtrans=; ' + past + '; domain=.' + host;
        document.cookie = 'googtrans=; ' + past + '; domain=' + root;
        document.cookie = 'googtrans=; ' + past + '; domain=.' + root;
    }
    clearTranslateCookies();

    // ── Suppress Google Translate Banner ─────────────────────────────────────────────
    // GTranslate injects a fixed iframe banner that pushes page content down.
    // We inject a <style> rule once to permanently suppress it.
    (function suppressGTranslateBanner() {
        if (window.location.hostname.indexOf('studio') !== -1) return;
        if (document.getElementById('ai-reader-gtranslate-suppress')) return;
        var style = document.createElement('style');
        style.id  = 'ai-reader-gtranslate-suppress';
        style.textContent = [
            '.goog-te-banner-frame { display: none !important; }',
            '.skiptranslate > iframe { display: none !important; }',
            'body.translated-ltr, body.translated-rtl {',
            '  top: 0 !important;',
            '  margin-top: 0 !important;',
            '  padding-top: 0 !important;',
            '}'
        ].join('\n');
        document.head.appendChild(style);
    })();

    // ── Settings Persistence ─────────────────────────────────────────────────────────
    // Restore saved speed/pitch/voice from sessionStorage so settings survive
    // unit-to-unit navigation within the same tab.
    (function restoreSettings() {
        var savedSpeed = sessionStorage.getItem('ai_reader_speed');
        var savedPitch = sessionStorage.getItem('ai_reader_pitch');
        var savedVoice = sessionStorage.getItem('ai_reader_voice');

        if (savedSpeed) {
            speedSlider.value    = savedSpeed;
            speedVal.textContent = parseFloat(savedSpeed).toFixed(1) + 'x';
        }
        if (savedPitch) {
            pitchSlider.value    = savedPitch;
            pitchVal.textContent = parseFloat(savedPitch).toFixed(1);
        }
        // Voice is restored after the voice list populates (see populateVoices)
        if (savedVoice) {
            voiceSelect.dataset.pendingVoice = savedVoice;
        }
    })();

    // ── Smart Text Selector ──────────────────────────────────────────────────────────
    // Scope reading to the Open edX unit content container only.
    // This prevents reading navigation, headers, footers, etc.
    var UNIT_SCOPE        = '.vert-mod, .xblock-student_view-vertical, .unit-content, .course-content';
    var READABLE_SELECTOR = 'h1, h2, h3, h4, p, li, blockquote';
    var SKIP_CLASSES      = [
        'ai-reader-widget',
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

    // ── Progress ──────────────────────────────────────────────────────────────────────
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

    // ── Highlight ─────────────────────────────────────────────────────────────────────
    // Only removes the highlight class. Cursor style is handled separately in
    // addClickListeners (set) and stopReading (cleared).
    function clearHighlight() {
        readables.forEach(function(el) {
            el.classList.remove('ai-reader-highlight');
        });
    }

    function clearClickCursors() {
        readables.forEach(function(el) {
            el.style.cursor = '';
            el.removeAttribute('title');
        });
    }

    function addClickListeners() {
        readables.forEach(function(el, idx) {
            el.style.cursor = 'pointer';
            el.setAttribute('title', 'Click to jump here');
            // Use a named data attribute to avoid duplicate listeners
            if (!el.dataset.aiClickBound) {
                el.dataset.aiClickBound = '1';
                el.addEventListener('click', function() {
                    if (!isPlaying && !isPaused) return; // only active while reading
                    synth.cancel();
                    clearHeartbeat();
                    currentIdx = idx;
                    readNext();
                });
            }
        });
    }

    // ── Chrome 15-second TTS Cutoff Workaround ────────────────────────────────────────
    // Chrome has a known bug where speechSynthesis stops speaking mid-utterance after ~15s.
    // Workaround: call pause() + resume() every 10 seconds to keep the engine alive.
    function startHeartbeat() {
        clearHeartbeat();
        heartbeatTimer = setInterval(function() {
            if (synth.speaking && !isPaused) {
                synth.pause();
                synth.resume();
            }
        }, 10000);
    }

    function clearHeartbeat() {
        if (heartbeatTimer) {
            clearInterval(heartbeatTimer);
            heartbeatTimer = null;
        }
    }

    // ── TTS Core ──────────────────────────────────────────────────────────────────────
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

        var utterance   = new SpeechSynthesisUtterance(text);
        utterance.rate  = parseFloat(speedSlider.value);
        utterance.pitch = parseFloat(pitchSlider.value);
        utterance.lang  = currentLang;

        // Use manually selected voice if set (overrides auto-lang)
        var voices       = synth.getVoices();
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

        utterance.onerror = function(e) {
            // Ignore 'interrupted' errors (caused by our own synth.cancel calls)
            if (e.error === 'interrupted' || e.error === 'canceled') return;
            clearHeartbeat();
            isPlaying = false;
            isPaused  = false;
            clearHighlight();
            clearProgress();
            playBtn.classList.remove('reading');
            playLabel.textContent = 'Read Aloud';
        };

        synth.speak(utterance);
        startHeartbeat();
    }

    function stopReading() {
        clearHeartbeat();
        synth.cancel();
        clearHighlight();
        clearClickCursors();
        lastStoppedIdx = currentIdx; // remember position for resume
        isPlaying      = false;
        isPaused       = false;
        currentIdx     = 0;
        playBtn.classList.remove('reading');
        playLabel.textContent = 'Read Aloud';
        clearProgress();
    }

    // ── Button Handlers ───────────────────────────────────────────────────────────────
    playBtn.addEventListener('click', function() {
        if (isPlaying && isPaused) {
            // Resume paused reading
            synth.resume();
            isPaused = false;
            startHeartbeat();
            playBtn.classList.add('reading');
            playLabel.textContent = 'Reading...';
        } else if (!isPlaying) {
            gatherReadables();
            if (readables.length === 0) {
                alert('No readable text found on this page.');
                return;
            }
            addClickListeners();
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
            clearHeartbeat();
            isPaused = true;
            playBtn.classList.remove('reading');
            playLabel.textContent = 'Resume';
        }
    });

    stopBtn.addEventListener('click', function() {
        stopReading();
    });

    // ── Keyboard Shortcuts ────────────────────────────────────────────────────────────
    // Space = play/pause (when widget is focused or reading), Escape = stop
    document.addEventListener('keydown', function(e) {
        // Only activate shortcuts if a form element doesn't have focus
        var active = document.activeElement;
        var isFormField = active && ['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].indexOf(active.tagName) > -1;
        if (isFormField) return;

        if (e.key === ' ' || e.code === 'Space') {
            if (isPlaying && !isPaused) {
                e.preventDefault();
                pauseBtn.click();
            } else if (isPlaying && isPaused) {
                e.preventDefault();
                playBtn.click();
            } else if (!isPlaying) {
                // Only trigger if reading has been started at least once
                // (avoids hijacking Space on unrelated pages)
                if (readables.length > 0) {
                    e.preventDefault();
                    playBtn.click();
                }
            }
        }

        if (e.key === 'Escape') {
            if (isPlaying || isPaused) {
                e.preventDefault();
                stopReading();
            }
        }
    });

    // ── Settings Toggle ───────────────────────────────────────────────────────────────
    settingsToggle.addEventListener('click', function() {
        var isExpanded = settingsToggle.getAttribute('aria-expanded') === 'true';
        settingsToggle.classList.toggle('active');
        settingsPanel.classList.toggle('open');
        settingsToggle.setAttribute('aria-expanded', isExpanded ? 'false' : 'true');
    });

    // ── Slider Live Update + Persistence ─────────────────────────────────────────────
    speedSlider.addEventListener('input', function() {
        speedVal.textContent = parseFloat(this.value).toFixed(1) + 'x';
        sessionStorage.setItem('ai_reader_speed', this.value);
    });
    pitchSlider.addEventListener('input', function() {
        pitchVal.textContent = parseFloat(this.value).toFixed(1);
        sessionStorage.setItem('ai_reader_pitch', this.value);
    });

    // ── Populate Voice List ───────────────────────────────────────────────────────────
    function populateVoices() {
        var voices = synth.getVoices();
        if (voices.length === 0) return; // wait for next voiceschanged event
        voiceSelect.innerHTML = '<option value="">Default</option>';
        voices.forEach(function(v) {
            var opt = document.createElement('option');
            opt.value = v.name;
            opt.textContent = v.name + ' (' + v.lang + ')';
            voiceSelect.appendChild(opt);
        });
        // Restore pending saved voice selection
        var pending = voiceSelect.dataset.pendingVoice;
        if (pending) {
            voiceSelect.value = pending;
            delete voiceSelect.dataset.pendingVoice;
        }
    }
    populateVoices();
    if (synth.onvoiceschanged !== undefined) {
        synth.onvoiceschanged = populateVoices;
    }

    voiceSelect.addEventListener('change', function() {
        sessionStorage.setItem('ai_reader_voice', this.value);
    });

    // ── Language Picker → Google Translate ───────────────────────────────────────────
    // We drive Google Translate by manipulating its hidden combo box.
    // sessionStorage persists the choice across units in the same tab,
    // but resets when the tab is closed. No cookies, no global bleed.
    //
    // FIX: Uses exponential back-off retry (up to 10 attempts, ~3s total)
    // instead of a hard-coded 1.5s delay, making it reliable even on slow connections.

    function applyLanguage(langCode) {
        if (!langCode || langCode === 'en') return;
        var attempts = 0;
        var delay    = 200;

        function tryApply() {
            var combo = document.querySelector('.goog-te-combo');
            if (combo) {
                combo.value = langCode;
                combo.dispatchEvent(new Event('change'));
            } else if (attempts < 10) {
                attempts++;
                delay = Math.min(delay * 1.5, 1000); // exponential back-off, max 1s
                setTimeout(tryApply, delay);
            }
            // If all 10 attempts fail, silently give up (GTranslate script may be blocked)
        }
        tryApply();
    }

    // Restore language from previous unit navigation in this tab
    (function() {
        var saved = sessionStorage.getItem('ai_reader_lang');
        if (saved && saved !== 'en') {
            currentLang        = saved;
            langSelect.value   = saved;
            // Start applying after a short initial wait for the GTranslate script to load,
            // then the exponential back-off in applyLanguage handles any remaining delay.
            setTimeout(function() { applyLanguage(saved); }, 800);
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

        currentLang = langCode;
        sessionStorage.setItem('ai_reader_lang', langCode);
        applyLanguage(langCode);
    });

    // ── Cleanup ───────────────────────────────────────────────────────────────────────
    window.addEventListener('beforeunload', function() {
        clearHeartbeat();
        synth.cancel();
    });
}
