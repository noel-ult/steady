# Offline voice prompts

Steady includes 63 **synthetic demo clips** per language. They were generated locally, paced with pauses and normalized to about −18 LUFS. Playback needs only the MP3s. No microphone, model download or speech service is needed to play them.

**Guided head and eye exercise** opens with **One target** showing a 3D head beside a stationary X. **Two targets** switches to an illustration with a sun and a leaf. **Show me the exercise** starts a watch-only 3D example. The viewer keeps their head still. Each illustration has 12 seconds for narration and observation. Replay and language changes restart the current step. **Dizziness advice** asks about a previous episode and speaks the matching advice. Someone without an exercise plan can finish after watching or reading the advice.

**My therapist taught me this** requires a button press on the welcome screen or in the example. It closes the preview. **Before moving** asks if the person feels well and sees the X or both pictures clearly while still. One target requires a separate choice of taught direction. Both need Start.

- **One target with camera guidance** begins with `findCentre`. A stable reference allows `smallTurn` or `smallNod`. When needed, `returnCentre` prompts a return. A confirmed return can trigger `otherWay`. A new opposite pair can trigger `bothWays`. Missing evidence can lead to `comfortablePace`. Lost tracking cues `restHead` once across repeated dropouts. [Turn guide](../src/session/turnGuide.ts) leaves time for the bilingual clips and suppresses late directions.
- **One target with timed guidance** uses `coachTurn` or `coachNod`. At ten seconds it can add `otherTurn` or `otherNod` if enough time remains. Before Start, a denied camera leaves timed guidance available. If the camera fails during practice, the guide rests for the remainder of the round. The Family demo uses the shorter `focus` and `rest` cues.
- **Two targets** uses `shiftIntro` and one 12-second `shiftExample`. The pre-practice check and setup use `shiftCheck` and `shiftGuide`. In practice, [the guide](../src/session/shiftGuide.ts) separates `sunEyes`, `sunHead`, `leafEyes` and `leafHead`. With the camera on, the guide waits for a settled head before each head cue and an observed shift before moving on to the leaf. A movement clip can start only within 550 ms of its matching cue. If the clip fails, the app can use an available local voice within that window. The initial eyes-only cue can accommodate a brief camera startup gap while it waits for a fresh reference. Interruptions after this cue lead to rest until the next check-in.
- **After rest**, Steady asks about clarity and comfort compared with the start. A spoken positive answer can continue without reopening the camera. **X is blurry** or **Picture is blurry** ends practice and prompts rest and a discussion with the therapist. For two pictures, the check uses `shiftCameraReview` when tapping can resume capture, otherwise `shiftReview`. A blur report or **Stop and rest** leads to `shiftStop`.

[Audio loading](../src/accessibility/audio.ts) requests related files together in a fixed order and plays only the selected clip. Separate groups cover intentions, past episodes, exercise introductions, demonstrations, setup, direction names, timed directions, endings, check-ins and movement or rest prompts. This limits what a single file request reveals about a choice or observation. The host can still log asset requests. Both languages are cached for offline playback.

With sound on, Help reads the immediate safety message and emergency warning. **Guide me while I rest** adds the calm rest cue after the warning. Choosing a call or message link cancels playback, including pending cues.

The standing guide explains the purpose of the two check-ins, asks how the user feels while seated, repeats the selected intention and checks in again after the optional rise. “Medicine” names the user's choice. The prompt gives no dosing instructions or reminders to take medication.

Both languages retain eight older files for compatibility. Head and eyes uses `vorIntro.mp3` or `shiftIntro.mp3` in place of `welcomeSeat.mp3`. The standing guide opens with `standPurpose.mp3` in place of `choose.mp3`. `guide.mp3` replaces `prepare.mp3` and `rising.mp3` replaces `rise.mp3`. The seated pause uses the intention cue in place of `feet.mp3`. The new directional cues replace `horizontal.mp3` and `vertical.mp3`. The handoff stays quiet and `send.mp3` is unused.

## Recording replacements

With the speaker’s permission, record the lines below in a quiet room. Replace the matching MP3 in `public/audio/en-IN/` or `public/audio/ml-IN/` using the same filename. Match the existing 24 kHz mono, 80 kbps MP3 format and leave short pauses between instructions. Read 112 **one digit at a time**. Rebuild and verify the new clips on a phone offline after the app updates its cache. Have fluent speakers check the wording and timing before using the demo with participants.

<details>
<summary>Recording script</summary>

| File | Indian English | മലയാളം |
| --- | --- | --- |
| home.mp3 | How are you feeling? | ഇപ്പോൾ എങ്ങനെയുണ്ട്? |
| vorIntro.mp3 | Sit with support. Watch how the head moves while the eyes stay on the X. Only practise if a therapist has taught you. | പുറം ചാരിയിരിക്കൂ. തല ചലിക്കുമ്പോഴും നോട്ടം അക്ഷരത്തിൽ ഉറപ്പിക്കുന്നു. ആദ്യം നോക്കിയാൽ മതി. തെറാപ്പിസ്റ്റ് പഠിപ്പിച്ചിട്ടുണ്ടെങ്കിൽ മാത്രം പരിശീലിക്കൂ. |
| vorCheck.mp3 | Did the letter stay clear? Do you feel as well as before? Tap to continue with the camera only if you feel well. | അക്ഷരം വ്യക്തമായി കാണാമായിരുന്നോ? മുമ്പത്തെപ്പോലെ സുഖമാണോ? സുഖമാണെങ്കിൽ മാത്രം ക്യാമറയോടെ തുടരാൻ അമർത്തൂ. |
| vorStop.mp3 | Stop and rest. Stay seated. If the letter blurred or you felt uncomfortable, ask your therapist before trying again. | നിർത്തി വിശ്രമിക്കൂ. ഇരുന്നാൽ മതി. അക്ഷരം മങ്ങിയാലോ ബുദ്ധിമുട്ട് തോന്നിയാലോ വീണ്ടും പരിശീലിക്കുന്നതിന് മുമ്പ് തെറാപ്പിസ്റ്റിനോട് ചോദിക്കൂ. |
| shiftIntro.mp3 | Watch the eyes move first. The head follows from the sun to the leaf. Only practise if a therapist has taught you. | ആദ്യം കണ്ണുകൾ ചലിക്കുന്നു. പിന്നാലെ തലയും. തെറാപ്പിസ്റ്റ് പഠിപ്പിച്ചിട്ടുണ്ടെങ്കിൽ മാത്രം പരിശീലിക്കൂ. |
| shiftExample.mp3 | Keep your head still. The eyes move first. The head follows. Now watch the eyes and head turn to the leaf. | തല അനക്കേണ്ട. ആദ്യം കണ്ണുകൾ ചലിക്കുന്നു. പിന്നാലെ തലയും. ഇനി ഇലയിലേക്ക് നോക്കുന്നത് കാണൂ. |
| shiftCheck.mp3 | Sit with support. Keep your head still. Do you feel well and see both pictures clearly? | പുറം ചാരിയിരിക്കൂ. തല അനക്കേണ്ട. സുഖമാണോ? രണ്ടു ചിത്രങ്ങളും വ്യക്തമായി കാണാമോ? |
| shiftGuide.mp3 | Stay seated. Move your eyes first, then your head, as your therapist showed you. Stop if either picture blurs. | ഇരിക്കൂ. പഠിപ്പിച്ചതുപോലെ ആദ്യം കണ്ണുകളും പിന്നെ തലയും തിരിക്കൂ. ചിത്രം മങ്ങിയാൽ നിർത്തൂ. |
| sunEyes.mp3 | Eyes only. Look at the sun. | കണ്ണുകൾ മാത്രം സൂര്യനിലേക്ക്. |
| sunHead.mp3 | Gently turn your head towards the sun. | പതുക്കെ തല സൂര്യനിലേക്ക് തിരിക്കൂ. |
| leafEyes.mp3 | Eyes only. Look at the leaf. | കണ്ണുകൾ മാത്രം ഇലയിലേക്ക്. |
| leafHead.mp3 | Gently turn your head towards the leaf. | പതുക്കെ തല ഇലയിലേക്ക് തിരിക്കൂ. |
| shiftReview.mp3 | Did both pictures stay clear? Do you feel as well as before? Stop if you feel unwell. | രണ്ടു ചിത്രങ്ങളും വ്യക്തമായി കണ്ടോ? മുമ്പത്തെപ്പോലെ സുഖമാണോ? സുഖമില്ലെങ്കിൽ നിർത്തൂ. |
| shiftCameraReview.mp3 | Did both pictures stay clear? Do you feel as well as before? Tap to continue with the camera only if you feel well. | രണ്ടു ചിത്രങ്ങളും വ്യക്തമായി കണ്ടോ? മുമ്പത്തെപ്പോലെ സുഖമാണോ? സുഖമാണെങ്കിൽ മാത്രം ക്യാമറ തുടരാൻ അമർത്തൂ. |
| shiftStop.mp3 | Stop and rest. Stay seated. If a picture blurred or you felt uncomfortable, ask your therapist before trying again. | നിർത്തി വിശ്രമിക്കൂ. ഇരുന്നാൽ മതി. ചിത്രം മങ്ങിയാലോ ബുദ്ധിമുട്ട് തോന്നിയാലോ വീണ്ടും പരിശീലിക്കുന്നതിന് മുമ്പ് തെറാപ്പിസ്റ്റിനോട് ചോദിക്കൂ. |
| standPurpose.mp3 | We’ll check how you feel before and after standing. What are you getting up for? | എഴുന്നേൽക്കുന്നതിന് മുമ്പും ശേഷവും സുഖമാണോ എന്ന് നോക്കാം. എന്തിനാണ് എഴുന്നേൽക്കുന്നത്? |
| welcomeSeat.mp3 | Let’s start sitting down. Support your back. Rest both feet on the floor. Are you feeling well? | നമുക്ക് ഇരുന്നു തുടങ്ങാം. പുറം ചാരിയിരിക്കൂ. രണ്ടു കാലും തറയിൽ വയ്ക്കൂ. സുഖമാണോ? |
| targetCheck.mp3 | Sit with support. Keep your head still. Do you feel well, and can you see the letter clearly? | ചാരിയിരിക്കൂ. തല അനക്കേണ്ട. ഇപ്പോൾ സുഖമാണോ? അക്ഷരം വ്യക്തമായി കാണാമോ? |
| watchTurn.mp3 | Keep your head still. The face turns one way, comes back, then turns the other way. The eyes stay on the X. | നോക്കിയാൽ മതി. തല അനക്കേണ്ട. മുഖം ഒരു വശത്തേക്ക് തിരിഞ്ഞ് നേരെയാകുന്നു. പിന്നെ മറുവശത്തേക്ക്. നോട്ടം അക്ഷരത്തിൽ തന്നെ. |
| watchNod.mp3 | Keep watching. The head nods down and comes back. Then it tilts up and back. The eyes stay on the same letter. | നോക്കിക്കൊണ്ടിരിക്കൂ. തല താഴ്ത്തി നേരെയാക്കുന്നു. പിന്നെ ഉയർത്തി നേരെയാക്കുന്നു. നോട്ടം അതേ അക്ഷരത്തിൽ തന്നെ. |
| watchEnd.mp3 | You can finish here. Only practise if your therapist has taught you this exercise. | ഇവിടെ നിർത്താം. തെറാപ്പിസ്റ്റ് ഈ വ്യായാമം പഠിപ്പിച്ചിട്ടുണ്ടെങ്കിൽ മാത്രം പരിശീലിക്കൂ. |
| planFirst.mp3 | Stay seated. Ask a clinician about your dizziness before trying head movements. | ഇരിക്കൂ. തല ചലിപ്പിച്ച് പരിശീലിക്കുന്നതിന് മുമ്പ് തലകറക്കത്തെക്കുറിച്ച് ഡോക്ടറോട് ചോദിക്കൂ. |
| findCentre.mp3 | Look straight at the X. | അക്ഷരത്തിലേക്ക് നേരെ നോക്കൂ. |
| smallTurn.mp3 | Turn your head a little to one side and back. | തല ഒരു വശത്തേക്ക് അൽപം തിരിച്ച് നേരെയാക്കൂ. |
| smallNod.mp3 | Nod a little and come back to centre. | തല അൽപം താഴ്ത്തി നേരെയാക്കൂ. |
| returnCentre.mp3 | Gently come back to centre. | പതുക്കെ തല നേരെയാക്കൂ. |
| otherWay.mp3 | If comfortable, go the other way and back. | സുഖമാണെങ്കിൽ മറുവശത്തേക്ക് നീക്കി നേരെയാക്കൂ. |
| bothWays.mp3 | If comfortable, keep alternating at your own pace. | സുഖമാണെങ്കിൽ പതുക്കെ ഇരുവശത്തേക്കും തുടരൂ. |
| coachTurn.mp3 | Keep your eyes on the letter. Turn a little to one side and back, at your own pace. | അക്ഷരത്തിലേക്ക് നോക്കൂ. തല പതുക്കെ ഒരു വശത്തേക്ക് അൽപം തിരിച്ച് നേരെയാക്കൂ. |
| coachNod.mp3 | Keep your eyes on the letter. Gently nod a little and come back to centre. | അക്ഷരത്തിലേക്ക് നോക്കൂ. തല പതുക്കെ അൽപം താഴ്ത്തി നേരെയാക്കൂ. |
| otherTurn.mp3 | If comfortable, turn a little to the other side and back. | സുഖമാണെങ്കിൽ, തല മറുവശത്തേക്ക് അൽപം തിരിച്ച് നേരെയാക്കൂ. |
| otherNod.mp3 | If comfortable, look at the same letter as you lift your chin a little and return. | സുഖമാണെങ്കിൽ, അക്ഷരത്തിലേക്ക് നോക്കി താടി അൽപം ഉയർത്തി നേരെയാക്കൂ. |
| comfortablePace.mp3 | Keep it comfortable. Stop and rest if the letter blurs. | സാവധാനം ചെയ്യൂ. അക്ഷരം മങ്ങിയാൽ നിർത്തി വിശ്രമിക്കൂ. |
| restHead.mp3 | Rest your head. Stay seated. Take your time. | തല അനക്കാതെ ഇരിക്കൂ. സമയം എടുത്ത് വിശ്രമിക്കൂ. |
| pattern.mp3 | When have you felt dizzy before? Getting up, turning in bed, or another time? | മുമ്പ് എപ്പോഴാണ് തല കറങ്ങിയത്? എഴുന്നേൽക്കുമ്പോഴോ, കിടക്കയിൽ തിരിയുമ്പോഴോ, അതോ മറ്റൊരു സമയത്തോ? |
| gettingUp.mp3 | Stay seated. If you feel dizzy after getting up, sit back down safely. Ask your doctor to check your blood pressure when you change position. | ഇരിക്കൂ. എഴുന്നേൽക്കുമ്പോൾ തല കറങ്ങിയാൽ സുരക്ഷിതമായി വീണ്ടും ഇരിക്കൂ. ഇരിക്കുമ്പോഴും നിൽക്കുമ്പോഴും രക്തസമ്മർദം പരിശോധിക്കാൻ ഡോക്ടറോട് പറയൂ. |
| rolling.mp3 | Keep your head comfortable. Do not try to bring on the spinning. Ask a clinician to check what happens when you turn in bed. | തല സുഖമായി വയ്ക്കൂ. തലകറക്കം വരുത്താൻ ശ്രമിക്കരുത്. കിടക്കയിൽ തിരിയുമ്പോൾ തല കറങ്ങുന്നത് ഡോക്ടറോട് പറയൂ. |
| unsure.mp3 | Stay seated. Ask someone to stay with you if you need support. Tell your doctor when the dizziness starts and how long it lasts. | ഇരിക്കൂ. സഹായം വേണമെങ്കിൽ ആരോടെങ്കിലും കൂടെയിരിക്കാൻ പറയൂ. തലകറക്കം എപ്പോൾ തുടങ്ങുന്നു, എത്ര നേരം നീളുന്നു എന്ന് ഡോക്ടറോട് പറയൂ. |
| quietRest.mp3 | Stay sitting or lying down. Rest somewhere quiet. Ask someone nearby to stay with you. Do not get up while dizzy. | ഇരിക്കുകയോ കിടക്കുകയോ ചെയ്യൂ. ശാന്തമായ സ്ഥലത്ത് വിശ്രമിക്കൂ. അടുത്തുള്ള ഒരാളോട് കൂടെയിരിക്കാൻ പറയൂ. തല കറങ്ങുമ്പോൾ എഴുന്നേൽക്കരുത്. |
| guide.mp3 | Sit comfortably. Choose only the head movement your therapist has shown you. | സുഖമായി ഇരിക്കൂ. തെറാപ്പിസ്റ്റ് കാണിച്ചുതന്ന തലയുടെ ചലനം മാത്രം തിരഞ്ഞെടുക്കൂ. |
| horizontal.mp3 | Keep the letter clear. Turn your head gently from side to side, as you were shown. | അക്ഷരം വ്യക്തമായി കാണാൻ ശ്രദ്ധിക്കൂ. പഠിപ്പിച്ചതുപോലെ തല പതുക്കെ ഇരുവശത്തേക്കും തിരിക്കൂ. |
| vertical.mp3 | Keep the letter clear. Move your head gently up and down, as you were shown. | അക്ഷരം വ്യക്തമായി കാണാൻ ശ്രദ്ധിക്കൂ. പഠിപ്പിച്ചതുപോലെ തല പതുക്കെ മുകളിലേക്കും താഴേക്കും ചലിപ്പിക്കൂ. |
| clarity.mp3 | Did the letter stay clear? Do you feel as well as before? Stop if you feel unwell. | അക്ഷരം വ്യക്തമായി കാണാമായിരുന്നോ? മുമ്പത്തെപ്പോലെ സുഖമാണോ? സുഖമില്ലെങ്കിൽ നിർത്തൂ. |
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

The question and four intention clips, the guided head movements, the sun and leaf prompts and the new check-ins use the female voices from these [Indian English](https://huggingface.co/sulabhkatiyar/indic-tiny-tts-english/tree/c2b1dd7607a2198483a7373a4d861e6663cc1c7c) and [Malayalam](https://huggingface.co/sulabhkatiyar/indic-tiny-tts-malayalam/tree/4a95a196354826c52729065d46da2fa3d4d1dd31) model revisions. They were rendered locally with ONNX Runtime at 90% speed, with short gaps between sentences. The walk clips reuse the first three sentences of the existing cues with newly synthesized endings. FFmpeg reduced low-frequency noise, normalized loudness and encoded the MP3s. Each file embeds model and training data credits.
