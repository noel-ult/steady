# Offline voice prompts

Steady includes 49 **synthetic demo clips** per language. They were generated locally, paced with pauses and normalized to about −18 LUFS. Playback needs only the MP3s. No microphone, model download or speech service is needed to play them.

The seated guide starts with support for the back and feet. **Start guided session** introduces a picture, then waits for the user. After 12 seconds a follow-up acknowledges a camera-observed return or offers a gentle reminder to rest. There is no turn request. Each question stops capture. Three self-paced rounds end with a spoken reminder that the camera cannot assess balance. There is also a **Stop** button. The two possible follow-ups load together, as do the next-round and summary recordings. The audio request alone cannot reveal which of those prompts played.

**Advice and examples** asks about a previous episode, then speaks the matching advice. Someone without an exercise plan can finish there. The optional 3D example tells the viewer to keep their own head still. Each illustration has 12 seconds for narration and observation. Replay and language changes restart the current step.

After explicit confirmation of prior instruction and a separate clarity check, practice starts with the selected direction. A second cue at ten seconds depends on the camera status, a fresh return to centre or a choice to use the timer alone. When a turn is missing or tracking fails, a comfort reminder replaces the opposite direction. Rest and the user's own clarity report follow. The Family demo uses the shorter `focus.mp3` and `rest.mp3` cues.

With sound on, Help reads the immediate safety message and emergency warning. **Guide me while I rest** adds the calm rest cue after the warning. Choosing a call or message link cancels playback, including pending cues.

The standing guide asks how the user feels while seated, repeats the selected intention and checks in again after the optional rise. “Medicine” names the user's choice. The prompt gives no dosing instructions or reminders to take medication.

Both languages retain six older files for compatibility. `guide.mp3` replaces `prepare.mp3` and `rising.mp3` replaces `rise.mp3`. The seated pause uses the intention cue in place of `feet.mp3`. The new directional cues replace `horizontal.mp3` and `vertical.mp3`. The handoff stays quiet and `send.mp3` is unused.

## Recording replacements

With the speaker’s permission, record the lines below in a quiet room. Replace the matching MP3 in `public/audio/en-IN/` or `public/audio/ml-IN/` using the same filename. Match the existing 24 kHz mono, 80 kbps MP3 format and leave short pauses between instructions. Read 112 **one digit at a time**. Rebuild and verify the new clips on a phone offline after the app updates its cache. Have fluent speakers check the wording and timing before using the demo with participants.

<details>
<summary>Recording script</summary>

| File | Indian English | മലയാളം |
| --- | --- | --- |
| home.mp3 | How are you feeling? | ഇപ്പോൾ എങ്ങനെയുണ്ട്? |
| welcomeSeat.mp3 | Let’s start sitting down. Support your back. Rest both feet on the floor. Are you feeling well? | നമുക്ക് ഇരുന്നു തുടങ്ങാം. പുറം ചാരിയിരിക്കൂ. രണ്ടു കാലും തറയിൽ വയ്ക്കൂ. സുഖമാണോ? |
| targetCheck.mp3 | Keep your head still. Look at the letter. Can you see it clearly and comfortably? | തല അനക്കാതെ അക്ഷരത്തിലേക്ക് നോക്കൂ. ബുദ്ധിമുട്ടില്ലാതെ വ്യക്തമായി കാണാമോ? |
| watchTurn.mp3 | Just watch. Keep your head still. The face turns gently while the eyes look straight ahead. | നോക്കിയാൽ മതി. തല അനക്കേണ്ട. കണ്ണുകൾ നേരെ നോക്കുമ്പോൾ മുഖം പതുക്കെ തിരിയുന്നു. |
| watchNod.mp3 | Keep watching. The head moves up and down. The eyes stay on the same spot. | നോക്കിക്കൊണ്ടിരിക്കൂ. തല മുകളിലേക്കും താഴേക്കും നീങ്ങുന്നു. കണ്ണുകൾ ഒരേ സ്ഥലത്ത് നോക്കുന്നു. |
| watchEnd.mp3 | You can finish here. Only practise if your therapist has taught you this exercise. | ഇവിടെ നിർത്താം. തെറാപ്പിസ്റ്റ് ഈ വ്യായാമം പഠിപ്പിച്ചിട്ടുണ്ടെങ്കിൽ മാത്രം പരിശീലിക്കൂ. |
| planFirst.mp3 | Stay seated. Ask a clinician about your dizziness before trying head movements. | ഇരിക്കൂ. തല ചലിപ്പിച്ച് പരിശീലിക്കുന്നതിന് മുമ്പ് തലകറക്കത്തെക്കുറിച്ച് ഡോക്ടറോട് ചോദിക്കൂ. |
| coachTurn.mp3 | Keep your eyes on the letter. Turn a little to one side and back, at your own pace. | അക്ഷരത്തിലേക്ക് നോക്കൂ. തല പതുക്കെ ഒരു വശത്തേക്ക് അൽപം തിരിച്ച് നേരെയാക്കൂ. |
| coachNod.mp3 | Keep your eyes on the letter. Gently nod a little and come back to centre. | അക്ഷരത്തിലേക്ക് നോക്കൂ. തല പതുക്കെ അൽപം താഴ്ത്തി നേരെയാക്കൂ. |
| otherTurn.mp3 | If comfortable, turn a little to the other side and back. | സുഖമാണെങ്കിൽ, തല മറുവശത്തേക്ക് അൽപം തിരിച്ച് നേരെയാക്കൂ. |
| otherNod.mp3 | If comfortable, look at the same letter as you lift your chin a little and return. | സുഖമാണെങ്കിൽ, അക്ഷരത്തിലേക്ക് നോക്കി താടി അൽപം ഉയർത്തി നേരെയാക്കൂ. |
| comfortablePace.mp3 | Keep it comfortable. Stop and rest if the letter blurs. | സാവധാനം ചെയ്യൂ. അക്ഷരം മങ്ങിയാൽ നിർത്തി വിശ്രമിക്കൂ. |
| guideFocus.mp3 | Stay seated. Rest your head comfortably. Notice the picture. Choose next when you are ready. | ഇരിക്കൂ. തല സുഖമായി വയ്ക്കൂ. ചിത്രം ശ്രദ്ധിക്കൂ. തയ്യാറാകുമ്പോൾ അടുത്തത് തിരഞ്ഞെടുക്കൂ. |
| guideAgain.mp3 | Take your time. Notice this picture. You do not need to turn your head. | സമയം എടുക്കൂ. ഈ ചിത്രം ശ്രദ്ധിക്കൂ. തല തിരിക്കേണ്ടതില്ല. |
| guideBack.mp3 | The camera saw your head move and come back. There is no need to repeat it. | തല ചലിച്ച് തിരികെ വന്നത് ക്യാമറയിൽ കണ്ടു. ആവർത്തിക്കേണ്ടതില്ല. |
| guideRest.mp3 | Keep your head comfortable. You can stop and rest at any time. | തല സുഖമായി വയ്ക്കൂ. എപ്പോൾ വേണമെങ്കിലും നിർത്തി വിശ്രമിക്കാം. |
| guideRecall.mp3 | Which picture did you see? Choose one, or skip this question. | ഏത് ചിത്രമാണ് കണ്ടത്? ഒന്നു തിരഞ്ഞെടുക്കൂ. ഈ ചോദ്യം ഒഴിവാക്കാം. |
| guideFeel.mp3 | Rest a moment. Was the picture clear? Did you feel comfortable? Stop if you feel unwell. | അൽപം വിശ്രമിക്കൂ. ചിത്രം വ്യക്തമായിരുന്നോ? സുഖമായി തോന്നിയോ? അസ്വസ്ഥതയുണ്ടെങ്കിൽ നിർത്തൂ. |
| guideSummary.mp3 | Your session has ended. Stay seated and rest. The camera cannot check your balance. | പരിശീലനം കഴിഞ്ഞു. ഇരുന്ന് വിശ്രമിക്കൂ. ശരീരത്തിന്റെ ബാലൻസ് ക്യാമറയ്ക്ക് പരിശോധിക്കാൻ കഴിയില്ല. |
| restHead.mp3 | Rest your head. Stay seated. Take your time. | തല അനക്കാതെ ഇരിക്കൂ. സമയം എടുത്ത് വിശ്രമിക്കൂ. |
| pattern.mp3 | When have you felt dizzy before? Getting up, turning in bed, or another time? | മുമ്പ് എപ്പോഴാണ് തല കറങ്ങിയത്? എഴുന്നേൽക്കുമ്പോഴോ, കിടക്കയിൽ തിരിയുമ്പോഴോ, അതോ മറ്റൊരു സമയത്തോ? |
| gettingUp.mp3 | Stay seated. If you feel dizzy after getting up, sit back down safely. Ask your doctor to check your blood pressure when you change position. | ഇരിക്കൂ. എഴുന്നേൽക്കുമ്പോൾ തല കറങ്ങിയാൽ സുരക്ഷിതമായി വീണ്ടും ഇരിക്കൂ. ഇരിക്കുമ്പോഴും നിൽക്കുമ്പോഴും രക്തസമ്മർദം പരിശോധിക്കാൻ ഡോക്ടറോട് പറയൂ. |
| rolling.mp3 | Keep your head comfortable. Do not try to bring on the spinning. Ask a clinician to check what happens when you turn in bed. | തല സുഖമായി വയ്ക്കൂ. തലകറക്കം വരുത്താൻ ശ്രമിക്കരുത്. കിടക്കയിൽ തിരിയുമ്പോൾ തല കറങ്ങുന്നത് ഡോക്ടറോട് പറയൂ. |
| unsure.mp3 | Stay seated. Ask someone to stay with you if you need support. Tell your doctor when the dizziness starts and how long it lasts. | ഇരിക്കൂ. സഹായം വേണമെങ്കിൽ ആരോടെങ്കിലും കൂടെയിരിക്കാൻ പറയൂ. തലകറക്കം എപ്പോൾ തുടങ്ങുന്നു, എത്ര നേരം നീളുന്നു എന്ന് ഡോക്ടറോട് പറയൂ. |
| quietRest.mp3 | Stay sitting or lying down. Rest somewhere quiet. Ask someone nearby to stay with you. Do not get up while dizzy. | ഇരിക്കുകയോ കിടക്കുകയോ ചെയ്യൂ. ശാന്തമായ സ്ഥലത്ത് വിശ്രമിക്കൂ. അടുത്തുള്ള ഒരാളോട് കൂടെയിരിക്കാൻ പറയൂ. തല കറങ്ങുമ്പോൾ എഴുന്നേൽക്കരുത്. |
| guide.mp3 | Sit comfortably. Choose only the head movement your therapist has shown you. | സുഖമായി ഇരിക്കൂ. തെറാപ്പിസ്റ്റ് കാണിച്ചുതന്ന തലയുടെ ചലനം മാത്രം തിരഞ്ഞെടുക്കൂ. |
| horizontal.mp3 | Keep the letter clear. Turn your head gently from side to side, as you were shown. | അക്ഷരം വ്യക്തമായി കാണാൻ ശ്രദ്ധിക്കൂ. പഠിപ്പിച്ചതുപോലെ തല പതുക്കെ ഇരുവശത്തേക്കും തിരിക്കൂ. |
| vertical.mp3 | Keep the letter clear. Move your head gently up and down, as you were shown. | അക്ഷരം വ്യക്തമായി കാണാൻ ശ്രദ്ധിക്കൂ. പഠിപ്പിച്ചതുപോലെ തല പതുക്കെ മുകളിലേക്കും താഴേക്കും ചലിപ്പിക്കൂ. |
| clarity.mp3 | Did the letter stay clear? Stop if you feel unwell. | അക്ഷരം വ്യക്തമായി കാണാനായോ? സുഖമില്ലെങ്കിൽ നിർത്തൂ. |
| prepare.mp3 | Sit comfortably. Place your device securely at eye level. | സുഖമായി ഇരിക്കൂ. ഫോൺ കണ്ണിന്റെ ഉയരത്തിൽ ഉറപ്പിച്ച് വയ്ക്കൂ. |
| focus.mp3 | Look at the letter. | അക്ഷരത്തിലേക്ക് നോക്കൂ. |
| rest.mp3 | Relax and rest. | ശരീരം അയച്ച് വിശ്രമിക്കൂ. |
| slower.mp3 | Slower. | കുറച്ചുകൂടി പതുക്കെ. |
| choose.mp3 | What are you getting up for? | എന്തിനാണ് എഴുന്നേൽക്കുന്നത്? |
| seated.mp3 | Stay seated. Do you feel dizzy, faint, or unsteady? | ഇരുന്നിടത്തു തന്നെ ഇരിക്കൂ. തല കറങ്ങുന്നുണ്ടോ? ബോധം പോകുന്നതുപോലെയോ ബാലൻസ് തെറ്റുന്നതുപോലെയോ തോന്നുന്നുണ്ടോ? |
| water.mp3 | Stay seated. Take a breath. Hold your support. Next, water. | ഇരിക്കൂ. പതുക്കെ ശ്വാസമെടുക്കൂ. കൈത്താങ്ങിൽ പിടിക്കൂ. അടുത്തത് വെള്ളം. |
| medicine.mp3 | Stay seated. Take a breath. Hold your support. Next, medicine. | ഇരിക്കൂ. പതുക്കെ ശ്വാസമെടുക്കൂ. കൈത്താങ്ങിൽ പിടിക്കൂ. അടുത്തത് മരുന്ന്. |
| restroom.mp3 | Stay seated. Take a breath. Hold your support. Next, the restroom. | ഇരിക്കൂ. പതുക്കെ ശ്വാസമെടുക്കൂ. കൈത്താങ്ങിൽ പിടിക്കൂ. അടുത്തത് ശുചിമുറി. |
| walk.mp3 | Stay seated. Take a breath. Hold your support. Next, a walk. | ഇരിക്കൂ. പതുക്കെ ശ്വാസമെടുക്കൂ. കൈത്താങ്ങിൽ പിടിക്കൂ. അടുത്തത് ചെറിയൊരു നടത്തം. |
| feet.mp3 | Stay seated. Gently move your feet up and down. | ഇരുന്നുകൊണ്ട് പാദങ്ങൾ പതുക്കെ മുകളിലേക്കും താഴേക്കും ചലിപ്പിക്കൂ. |
| settle.mp3 | Rest your feet on the floor. Keep steady support nearby. | പാദങ്ങൾ തറയിൽ വയ്ക്കൂ. പിടിക്കാൻ ഉറപ്പുള്ളൊരു താങ്ങ് അടുത്തുണ്ടാകണം. |
| steady.mp3 | Do you feel steady? | ഇപ്പോൾ ബാലൻസ് ഉണ്ടെന്ന് തോന്നുന്നുണ്ടോ? |
| rising.mp3 | If you choose to stand, hold your support. Rise slowly. Pause before walking. | എഴുന്നേൽക്കാൻ തീരുമാനിച്ചാൽ താങ്ങിൽ പിടിക്കൂ. പതുക്കെ എഴുന്നേൽക്കൂ. നടക്കുന്നതിന് മുൻപ് അൽപം നിൽക്കൂ. |
| afterRise.mp3 | If you stood up, how do you feel? If you feel dizzy, sit back down safely and ask for help. | എഴുന്നേറ്റെങ്കിൽ ഇപ്പോൾ എങ്ങനെയുണ്ട്? തല കറങ്ങുന്നെങ്കിൽ സുരക്ഷിതമായി വീണ്ടും ഇരിക്കൂ. സഹായം ചോദിക്കൂ. |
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

The question and four intention clips, the guided head movements and the new check-ins use the female voices from these [Indian English](https://huggingface.co/sulabhkatiyar/indic-tiny-tts-english/tree/c2b1dd7607a2198483a7373a4d861e6663cc1c7c) and [Malayalam](https://huggingface.co/sulabhkatiyar/indic-tiny-tts-malayalam/tree/4a95a196354826c52729065d46da2fa3d4d1dd31) model revisions. They were rendered locally with ONNX Runtime at 90% speed, with short gaps between sentences. The walk clips reuse the first three sentences of the existing cues with newly synthesized endings. FFmpeg reduced low-frequency noise, normalized loudness and encoded the MP3s. Each file embeds model and training data credits.
