function VideoTranscriptStudioEdit(runtime, element) {
    var $element = $(element);

    $element.find('#vt-save-btn').bind('click', function() {
        var handlerUrl = runtime.handlerUrl(element, 'studio_submit');
        var payload = {
            display_name: $element.find('#vt-display-name').val(),
            video_url:    $element.find('#vt-video-url').val(),
        };

        var statusEl = $element.find('#vt-studio-status')[0];
        if (statusEl) statusEl.textContent = 'Saving...';
        runtime.notify('save', {state: 'start'});

        $.post(handlerUrl, JSON.stringify(payload)).done(function(response) {
            if (statusEl) statusEl.textContent = '✓ Saved';
            runtime.notify('save', {state: 'end'});
        }).fail(function() {
            if (statusEl) statusEl.textContent = 'Error saving changes.';
            runtime.notify('save', {state: 'end'});
        });
    });

    $element.find('#vt-cancel-btn').bind('click', function() {
        runtime.notify('cancel', {});
    });
}



