function VideoTranscriptXBlock(runtime, element) {

    // ── DOM refs ─────────────────────────────────────────────────
    var $element     = $(element);
    var playerEl     = $element.find('#vt-player')[0];
    var langSelect   = $element.find('#vt-lang-select')[0];
    var cuesEl       = $element.find('#vt-transcript-cues')[0];
    var loadingEl    = $element.find('#vt-transcript-loading')[0];
    var handlerUrl   = playerEl ? playerEl.getAttribute('data-handler') : '';

    var player       = null;   // Video.js instance
    var cues         = [];     // parsed SRT cue objects: {start, end, text}
    var activeCueIdx = -1;
    var currentLang  = sessionStorage.getItem('vt_lang') || 'en';

    // ── Restore saved language in dropdown ───────────────────────
    langSelect.value = currentLang;

    // ── Initialise Video.js safely ───────────────────────────────
    function initVideoJS() {
        if (!playerEl) return;
        player = videojs(playerEl, {
            controls:   true,
            fluid:      true,
            responsive: true,
            techOrder:  ["youtube", "html5"]
        });

        player.ready(function() {
            loadTranscript(currentLang);
            player.on('timeupdate', function() {
                syncHighlight(player.currentTime());
            });
        });
    }

    if (playerEl) {
        if (typeof window.videojs !== 'undefined') {
            initVideoJS();
        } else {
            // Temporarily hide define.amd to prevent RequireJS from intercepting Video.js
            var oldDefine = window.define;
            window.define = undefined;

            loadScript('https://vjs.zencdn.net/8.6.1/video.min.js', function() {
                loadScript('https://cdnjs.cloudflare.com/ajax/libs/videojs-youtube/3.0.1/Youtube.min.js', function() {
                    // Restore define back to normal
                    window.define = oldDefine;
                    
                    // Expose globally just in case
                    if (typeof window.videojs === 'undefined' && typeof videojs !== 'undefined') {
                        window.videojs = videojs;
                    }
                    initVideoJS();
                });
            });
        }
    }

    function loadScript(src, callback) {
        var script = document.createElement('script');
        script.src = src;
        script.onload = callback;
        script.onerror = function(err) {
            console.error('Failed to load script:', src, err);
        };
        document.head.appendChild(script);
    }

    // ── SRT Parser ───────────────────────────────────────────────
    function parseSRT(srtText) {
        var result  = [];
        var blocks  = srtText.trim().split(/\n\s*\n/);

        blocks.forEach(function(block) {
            var lines = block.trim().split('\n');
            if (lines.length < 2) return;

            // Find the timestamp line
            var tsLine = '';
            var textLines = [];
            var foundTs = false;
            lines.forEach(function(line) {
                if (!foundTs && line.indexOf('-->') > -1) {
                    tsLine = line;
                    foundTs = true;
                } else if (foundTs) {
                    textLines.push(line);
                }
            });

            if (!tsLine) return;

            var times = tsLine.split('-->');
            if (times.length < 2) return;

            result.push({
                start: parseSRTTime(times[0].trim()),
                end:   parseSRTTime(times[1].trim()),
                text:  textLines.join(' ').trim(),
            });
        });

        return result;
    }

    function parseSRTTime(ts) {
        // "00:00:04,200" → seconds
        var parts = ts.replace(',', '.').split(':');
        return parseFloat(parts[0]) * 3600
             + parseFloat(parts[1]) * 60
             + parseFloat(parts[2]);
    }

    function formatTime(seconds) {
        var m = Math.floor(seconds / 60);
        var s = Math.floor(seconds % 60);
        return m + ':' + (s < 10 ? '0' : '') + s;
    }

    // ── Render cues in transcript panel ─────────────────────────
    function renderCues(parsedCues) {
        cuesEl.innerHTML = '';
        parsedCues.forEach(function(cue, idx) {
            var div  = document.createElement('div');
            div.className = 'vt-cue';
            div.dataset.idx = idx;

            var timeSpan = document.createElement('span');
            timeSpan.className = 'vt-cue-time';
            timeSpan.textContent = formatTime(cue.start);

            var textSpan = document.createElement('span');
            textSpan.className = 'vt-cue-text';
            textSpan.textContent = cue.text;

            div.appendChild(timeSpan);
            div.appendChild(textSpan);

            // Click to seek
            div.addEventListener('click', function() {
                if (player) player.currentTime(cue.start);
            });

            cuesEl.appendChild(div);
        });
    }

    // ── Sync highlight to current video time ────────────────────
    function syncHighlight(currentTime) {
        var newIdx = -1;
        for (var i = 0; i < cues.length; i++) {
            if (currentTime >= cues[i].start && currentTime < cues[i].end) {
                newIdx = i;
                break;
            }
        }

        if (newIdx === activeCueIdx) return;
        activeCueIdx = newIdx;

        var allCues = cuesEl.querySelectorAll('.vt-cue');
        allCues.forEach(function(el) { el.classList.remove('active'); });

        if (newIdx >= 0 && allCues[newIdx]) {
            allCues[newIdx].classList.add('active');
            allCues[newIdx].scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    }

    // ── Load transcript from server ──────────────────────────────
    function loadTranscript(lang) {
        loadingEl.style.display = 'flex';
        cuesEl.innerHTML = '';
        activeCueIdx = -1;

        var url = handlerUrl + '?lang=' + encodeURIComponent(lang);

        fetch(url)
            .then(function(r) { return r.json(); })
            .then(function(data) {
                loadingEl.style.display = 'none';

                if (data.error) {
                    showError(data.error);
                    return;
                }

                cues = parseSRT(data.srt || '');
                renderCues(cues);

                if (data.warning) {
                    showWarning(data.warning);
                }
            })
            .catch(function(err) {
                loadingEl.style.display = 'none';
                showError('Could not load transcript. ' + err.message);
            });
    }

    function showError(msg) {
        cuesEl.innerHTML = '<div class="vt-error">⚠ ' + msg + '</div>';
    }

    function showWarning(msg) {
        var w = document.createElement('div');
        w.style.cssText = 'padding:6px 14px;font-size:11px;color:#92400e;background:#fffbeb;border-bottom:1px solid #fde68a;';
        w.textContent = '⚠ ' + msg;
        cuesEl.prepend(w);
    }

    // ── Language picker ──────────────────────────────────────────
    langSelect.addEventListener('change', function() {
        var lang = this.value;
        currentLang = lang;
        sessionStorage.setItem('vt_lang', lang);
        loadTranscript(lang);
    });

    // ── Cleanup ──────────────────────────────────────────────────
    window.addEventListener('beforeunload', function() {
        if (player) player.dispose();
    });
}


// ── Studio Edit ──────────────────────────────────────────────────────────
function VideoTranscriptStudioEdit(runtime, element) {
    var saveBtn    = element.querySelector('#vt-save-btn');
    var cancelBtn  = element.querySelector('#vt-cancel-btn');
    var statusEl   = element.querySelector('#vt-studio-status');
    var handlerUrl = runtime.handlerUrl(element, 'studio_submit');

    saveBtn.addEventListener('click', function() {
        var payload = {
            display_name: element.querySelector('#vt-display-name').value,
            video_url:    element.querySelector('#vt-video-url').value,
        };

        fetch(handlerUrl, {
            method:  'POST',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify(payload),
        })
        .then(function(r) { return r.json(); })
        .then(function(data) {
            if (data.result === 'success') {
                statusEl.textContent = '✓ Saved';
                setTimeout(function() { runtime.notify('save', {state: 'end'}); }, 800);
            }
        });
    });

    cancelBtn.addEventListener('click', function() {
        runtime.notify('cancel', {});
    });
}
