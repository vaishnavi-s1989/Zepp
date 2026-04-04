I want to build an application that solves the following problem:

As a Amaze fit Bip 6 user, when I am ruuning I do not want to manually change/ select songs, this slows my pace, I want the song to be auto selected from my spotify account based on my current heart rate. 


## Answers to questions:

1. Heart rate usage
Prefer continuous HR (e.g. every few seconds during an activity) or on-demand / spot measurements?
Should the watch show HR and current song/playlist, or is it enough for the watch to send HR and the phone/cloud to control Spotify?
Answer: It is enough for the watch to send HR and the phone to control Spotify?
2. Spotify side
Will the user have Spotify Premium? (Needed for playback control and Connect.)
How should songs be chosen?
Pre-defined playlists per HR zone (e.g. “Chill” / “Cardio” / “Cooldown”) and we only switch playlists, or
BPM-based matching (we map HR to BPM and pick songs with similar BPM)?
Where should playback happen: phone only, phone + other Spotify Connect devices, or watch as controller only (no playback on watch)?
Answer: Yes, the user will have spotify premium. For MVP, slecet the technically easier option for choosing the song. 
3. Connectivity and sync
Should the watch talk to the cloud directly (Wi‑Fi/BLE to phone, then phone to cloud) or only via the Zepp app / companion app on the phone?
Answer: Select the option that is technically more feasible and low latency
Do you need offline behavior (e.g. cache last HR zone and apply when back online), or is “only when connected” acceptable for v1?
Answer: No offline functionality needed.
4. Backend and scale
Any preference or constraint for backend (e.g. AWS, GCP, serverless, or “keep it minimal”)?
Answer: For now let the app be hosted on IBM Cloud Code engine
Is this single-user/MVP first, or should we assume multi-user and auth from the start?
Answer: This is an MVP
5. Privacy and compliance
Any region or policy constraints (e.g. EU, health data not leaving device/country)? Should HR be processed only on-device or only in specific regions?
Answer: No such restrictions right now. 