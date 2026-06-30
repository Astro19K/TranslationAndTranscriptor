"""Setup for audio_transcript XBlock."""

import os
from setuptools import setup


def package_data(pkg, roots):
    """Generic function to find package_data.
    
    All of the files under each of the `roots` will be declared as package
    data for package `pkg`.
    """
    data = []
    for root in roots:
        for dirname, _, files in os.walk(os.path.join(pkg, root)):
            for fname in files:
                data.append(os.path.relpath(os.path.join(dirname, fname), pkg))

    return {pkg: data}


setup(
    name='xblock-audio-transcript',
    version='0.1',
    description='Audio Transcript XBlock with Able Player',   # TODO: write a better description.
    license='UNKNOWN',          # TODO: choose a license: 'AGPL v3' and 'Apache 2.0' are popular.
    packages=[
        'audio_transcript',
    ],
    install_requires=[
        'XBlock',
    ],
    entry_points={
        'xblock.v1': [
            'audio_transcript = audio_transcript:AudioTranscriptXBlock',
        ]
    },
    package_data=package_data("audio_transcript", ["static", "public"]),
)
