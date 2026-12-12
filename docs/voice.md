# Offline voice prompts

Steady includes 13 **synthetic demo clips** per language. They were generated locally, paced with pauses and normalized to about −18 LUFS. Playback needs only the MP3s. No microphone, model download or speech service is needed to play them.

## Recording replacements

With the speaker’s permission, record the lines below in a quiet room. Replace the matching MP3 in `public/audio/en-IN/` or `public/audio/ml-IN/` using the same filename. Match the existing 24 kHz mono, 80 kbps MP3 format and leave short pauses between instructions. Read 112 **one digit at a time**. Rebuild and verify the new clips on a phone offline after the app updates its cache. Have fluent speakers check the wording and timing before using the demo with participants.

<details>
<summary>Recording script</summary>

| File | Indian English | മലയാളം |
| --- | --- | --- |
| home.mp3 | How are you feeling? | ഇപ്പോൾ എങ്ങനെയുണ്ട്? |
| prepare.mp3 | Sit comfortably. Place your device securely at eye level. | സുഖമായി ഇരിക്കൂ. ഫോൺ കണ്ണിന്റെ ഉയരത്തിൽ ഉറപ്പിച്ച് വയ്ക്കൂ. |
| focus.mp3 | Look at the letter. | അക്ഷരത്തിലേക്ക് നോക്കൂ. |
| rest.mp3 | Relax and rest. | ശരീരം അയച്ച് വിശ്രമിക്കൂ. |
| slower.mp3 | Slower. | കുറച്ചുകൂടി പതുക്കെ. |
| feet.mp3 | Stay seated. Gently move your feet up and down. | ഇരുന്നുകൊണ്ട് പാദങ്ങൾ പതുക്കെ മുകളിലേക്കും താഴേക്കും ചലിപ്പിക്കൂ. |
| settle.mp3 | Rest your feet on the floor. Keep steady support nearby. | പാദങ്ങൾ തറയിൽ വയ്ക്കൂ. പിടിക്കാൻ ഉറപ്പുള്ളൊരു താങ്ങ് അടുത്തുണ്ടാകണം. |
| steady.mp3 | Do you feel steady? | ഇപ്പോൾ ബാലൻസ് ഉണ്ടെന്ന് തോന്നുന്നുണ്ടോ? |
| rise.mp3 | Hold your support. Rise slowly. Pause before walking. | താങ്ങിൽ പിടിക്കൂ. പതുക്കെ എഴുന്നേൽക്കൂ. നടക്കുന്നതിന് മുൻപ് അൽപം നിൽക്കൂ. |
| complete.mp3 | All done. Take your time. | കഴിഞ്ഞു. ധൃതി വേണ്ട. |
| unwell.mp3 | Sit or lie down safely. Don’t stand while dizzy. | സുരക്ഷിതമായി ഇരിക്കുകയോ കിടക്കുകയോ ചെയ്യൂ. തലകറങ്ങുമ്പോൾ എഴുന്നേൽക്കരുത്. |
| urgent.mp3 | For sudden dizziness, loss of balance, weakness on one side, changes to speech or vision, or a sudden severe headache, call one, one, two now. | പെട്ടെന്ന് തല കറങ്ങുകയോ, ബാലൻസ് തെറ്റുകയോ, ശരീരത്തിന്റെ ഒരു വശത്ത് ബലം കുറയുകയോ, സംസാരത്തിലോ കാഴ്ചയിലോ മാറ്റം വരുകയോ, കടുത്ത തലവേദന ഉണ്ടാകുകയോ ചെയ്താൽ, ഉടൻ ഒന്ന്, ഒന്ന്, രണ്ട് എന്ന നമ്പറിൽ വിളിക്കൂ. |
| send.mp3 | Tap Send in the next app. | അടുത്തതായി തുറക്കുന്ന ആപ്പിൽ സെൻഡ് അമർത്തൂ. |

</details>

## Credits

Sulabh Katiyar’s 2026 Indic Tiny TTS female voices and their training datasets are credited under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

- [Malayalam](https://huggingface.co/sulabhkatiyar/indic-tiny-tts-malayalam) uses [AI4Bharat Rasa](https://huggingface.co/datasets/ai4bharat/Rasa) by Praveen Srinivasa Varadhan, Ashwin Sankar, Giri Raju and Mitesh M. Khapra, INTERSPEECH 2024.
- [Indian English](https://huggingface.co/sulabhkatiyar/indic-tiny-tts-english) uses the [LIMMITS 2024 corpus](https://huggingface.co/datasets/iAkashPaul/limmits-2024) from the SYSPIN project, © Indian Institute of Science, Bangalore, SPIRE Lab. The model card notes that separate speaker consent for voice-model release is undocumented.

Both models use the [Matcha-TTS](https://github.com/shivammehta25/Matcha-TTS) architecture by Mehta et al. and [Vocos](https://huggingface.co/charactr/vocos-mel-24khz) by Hubert Siuzdak. The app includes only rendered speech.
