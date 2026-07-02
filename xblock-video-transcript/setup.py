from setuptools import setup, find_packages

setup(
    name='xblock-video-transcript',
    version='0.1',
    description='Open edX XBlock: Auto-transcribed video player with synchronized, multi-language transcript panel.',
    packages=find_packages(),
    install_requires=['XBlock'],
    entry_points={
        'xblock.v1': [
            'video_transcript = video_transcript.video_transcript:VideoTranscriptXBlock',
        ],
    },
)
