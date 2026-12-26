# Making the voices

Needs Python 3.12, `pip install qwen-tts`, ffmpeg, and two free models from Hugging Face:
`Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign` saved in `vd/` and `Qwen/Qwen3-TTS-12Hz-1.7B-Base` in `base/`.
Run everything from this folder.

1. `cast.py` describes each voice. `python design.py aina,daniel 1` makes a sample of each in `ref/`. The samples in use are here already.
2. `script.py` holds the lines. `python say.py 1,2 aina=1,daniel=1 AIN_01 DAN_01` records takes 1 and 2 in `take/`, in those voices.
3. `python finish.py ../../public/assets/audio/voice AIN_01 DAN_01` trims them, adds the phone, radio or loudspeaker sound, evens out the loudness and saves the `.mp3`. `PICK` in that file says which take is used.
