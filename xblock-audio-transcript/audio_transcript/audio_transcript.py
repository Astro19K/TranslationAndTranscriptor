import pkg_resources
from web_fragments.fragment import Fragment
from xblock.core import XBlock
from xblock.fields import Integer, Scope, String

class AudioTranscriptXBlock(XBlock):
    """
    XBlock providing an AI Language & Audio Assistant.
    """

    display_name = String(
        display_name="Display Name",
        help="Display name for this module",
        default="Language & Audio Assistant",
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
        
        # DO NOT call format() on html, so Javascript curly braces don't crash Python!
        frag = Fragment(html)
        
        frag.add_css(self.resource_string("static/css/audio_transcript.css"))
        frag.add_javascript(self.resource_string("static/js/audio_transcript.js"))
        
        frag.initialize_js('AudioTranscriptXBlock')
        return frag

    def studio_view(self, context=None):
        """
        The studio view of the AudioTranscriptXBlock, shown to instructors
        when editing the course.
        """
        html = self.resource_string("static/html/studio_edit.html")
        
        # DO NOT call format() on html
        frag = Fragment(html)
        
        frag.add_javascript(self.resource_string("static/js/studio_edit.js"))
        frag.initialize_js('AudioTranscriptXBlockStudioEdit')
        return frag

    @XBlock.json_handler
    def studio_submit(self, data, suffix=''):
        """
        Called when submitting the form in Studio.
        """
        self.display_name = data.get('display_name', self.display_name)
        return {'result': 'success'}

    @staticmethod
    def workbench_scenarios():
        """A canned scenario for display in the workbench."""
        return [
            ("AudioTranscriptXBlock",
             """<audio_transcript/>
             """),
        ]
