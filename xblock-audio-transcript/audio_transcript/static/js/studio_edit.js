function AudioTranscriptXBlockStudioEdit(runtime, element) {
    $(element).find('.save-button').bind('click', function() {
        var handlerUrl = runtime.handlerUrl(element, 'studio_submit');
        var data = {
            audio_url: $(element).find('input[name=audio_url]').val(),
            transcript_en_url: $(element).find('input[name=transcript_en_url]').val(),
            transcript_es_url: $(element).find('input[name=transcript_es_url]').val()
        };
        runtime.notify('save', {state: 'start'});
        $.post(handlerUrl, JSON.stringify(data)).done(function(response) {
            runtime.notify('save', {state: 'end'});
        });
    });

    $(element).find('.cancel-button').bind('click', function() {
        runtime.notify('cancel', {});
    });
}
