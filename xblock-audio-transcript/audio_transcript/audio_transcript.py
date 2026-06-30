import pkg_resources
from web_fragments.fragment import Fragment
from xblock.core import XBlock
from xblock.fields import Integer, Scope, String

class AudioTranscriptXBlock(XBlock):
    """
    XBlock providing an audiobook-style player with interactive transcript and language selector.
    """

    display_name = String(
        display_name="Display Name",
        help="Display name for this module",
        default="Audio Transcript",
        scope=Scope.settings,
    )
    
    audio_url = String(
        display_name="Audio URL",
        help="The URL to the .mp3 file",
        default="",
        scope=Scope.settings,
    )
    
    transcript_en_url = String(
        display_name="English Transcript URL",
        help="The URL to the English .vtt file",
        default="",
        scope=Scope.settings,
    )
    
    transcript_es_url = String(
        display_name="Spanish Transcript URL",
        help="The URL to the Spanish .vtt file",
        default="",
        scope=Scope.settings,
    )

    def resource_string(self, path):
        """Handy helper for getting resources from our kit."""
        data = pkg_resources.resource_string(__name__, path)
        return data.decode("utf8")

    def student_view(self, context=None):
        """
        The primary view of the AudioTranscriptXBlock, shown to students
        when viewing courses.
        """
        html = self.resource_string("static/html/audio_transcript.html")
        frag = Fragment(html.format(self=self))
        
        frag.add_css(self.resource_string("static/css/ableplayer.min.css"))
        frag.add_css(self.resource_string("static/css/audio_transcript.css"))
        
        # Able Player depends on jQuery, which is usually provided by Open edX.
        frag.add_javascript(self.resource_string("static/js/ableplayer.min.js"))
        frag.add_javascript(self.resource_string("static/js/audio_transcript.js"))
        
        frag.initialize_js('AudioTranscriptXBlock')
        return frag

    def studio_view(self, context=None):
        """
        The studio view of the AudioTranscriptXBlock, shown to instructors
        when editing the course.
        """
        html = self.resource_string("static/html/studio_edit.html")
        frag = Fragment(html.format(self=self))
        
        frag.add_javascript(self.resource_string("static/js/studio_edit.js"))
        frag.initialize_js('AudioTranscriptXBlockStudioEdit')
        return frag

    @XBlock.json_handler
    def studio_submit(self, data, suffix=''):
        """
        Called when submitting the form in Studio.
        """
        self.display_name = data.get('display_name', self.display_name)
        self.audio_url = data.get('audio_url', self.audio_url)
        self.transcript_en_url = data.get('transcript_en_url', self.transcript_en_url)
        self.transcript_es_url = data.get('transcript_es_url', self.transcript_es_url)

        return {'result': 'success'}

    @staticmethod
    def workbench_scenarios():
        """A canned scenario for display in the workbench."""
        return [
            ("AudioTranscriptXBlock",
             """<audio_transcript/>
             """),
        ]
