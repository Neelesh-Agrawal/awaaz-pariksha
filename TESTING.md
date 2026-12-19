# Testing Awaaz Pariksha (for a friend or a judge)

There are two ways to test. **A** takes two minutes. **B** checks what the judges check: that `docker compose up` works on a fresh computer.

You need **Google Chrome**, a microphone, ideally a headset, and an internet connection. Chrome's speech recognition is online.

## A. Just try it (no install)

1. Open **https://awaaz-pariksha.vercel.app** in Chrome and press **Try it as a teacher**. A demo school is made in your browser (no account).
2. **Teacher:** open **Classes** and upload `samples/class-7A.csv` (or the PDF). Open **Tests**: the ready-made test has code **427 913**. Or press **New test → Draft it with AI**, check it, and **Approve and publish**.
3. **Student:** switch to **Student** (top right), tap anywhere, and say the code, then a name from the class (*Riya Sharma* or *roll 14* for the demo test). The test starts by itself. Allow the microphone when Chrome asks.
4. Answer, then say **"submit"** and **"yes"**.
5. **Teacher:** **Results → Suggest marks with AI**, check, approve, **Publish results**. **Student:** **My results** reads the marks aloud.
6. Teacher voice: press **Alt+V** (or say **"Awaaz"** once the microphone is allowed) and try "open class 8 B", "show me the tests", "how did the class do", "stop".

Languages: say **"Hindi"** or **"Tamil"** on the student home. The app only switches if this device has a voice for that language (Chrome on a laptop has Hindi but usually no Tamil; Android phones usually have both).

## B. Run it with Docker, like a judge

1. Install **Docker Desktop** (docker.com) and start it. Wait until it says "Engine running".
2. Install **Git** (git-scm.com), or download the code as a ZIP from GitHub (green "Code" button, then "Download ZIP").
3. Open a terminal and run:

   ```
   git clone https://github.com/Neelesh-Agrawal/awaaz-pariksha.git
   cd awaaz-pariksha
   docker compose up
   ```

   The first run takes 2–4 minutes. It installs everything and runs the tests, then prints `Awaaz Pariksha on port 80. AI helper: key not set`.
4. Open **http://localhost:8080** in Chrome and allow the microphone.
5. To stop it, press Ctrl+C in the terminal, then run `docker compose down`.

"AI helper: key not set" is expected: no keys are needed. Unusual instructions get "Sorry, I did not understand" instead of going to the AI. To try the AI helper as well, create a file named `.env` in the folder with `GROQ_API_KEY=your_key` (free key at console.groq.com/keys), then run `docker compose up --build`.

**If it does not start:**
- **"port is already allocated":** something else uses port 8080. Close it, or change `"8080:80"` to `"8090:80"` in `docker-compose.yml` and open localhost:8090.
- **"Cannot connect to the Docker daemon":** Docker Desktop isn't running.

## What to try (10 minutes, eyes closed if you can)

The one rule: **to give an instruction, tap anywhere, press Space, or say "Awaaz"**. Everything else you say on a written question is your answer.

1. Open **https://awaaz-pariksha.vercel.app/student/practice**, tap anywhere and say **"start"** (the built-in practice paper, which stays on the device; say "1" or "start").
2. **Question 1:** after the question is read, just speak an answer of 2–3 sentences. Say "full stop" between sentences.
3. Press **Space** and say **"read it back"**.
4. Press Space: **"change [a word you said] to [another word]"**. Then Space: **"undo"**.
5. Press Space: **"delete [a word]"**.
6. Press Space: **"stop"**. Then say **"next question"** until you reach a multiple-choice question (6–8).
7. **Multiple choice:** say **"read the options"**, then **"I think it's Mercury"** (or **"option B"**), then **"lock it"**, then **"change it to C"**.
8. Reload the page (F5). Your answers and the locked option should still be there.
9. Say **"submit"**, then **"yes"**. Look at the answer sheet.

Also try:
- Other languages: pick one in the dropdown, or say "Hindi", "Tamil", "Malayalam", "Telugu" or "Kannada" on the student home (only languages the device can speak are offered; Android phones usually have them all).
- Spelling a sound-alike word: say "he was their, T H E R E"; the answer keeps "there".
- Teacher by voice: "create class 6 B and then a new test for it", on a class "add roll 1 Neelesh roll 2 Aryan", on a test "add one more question".
- Mixing languages in an answer.
- "How much time is left", "let me think", "mark for review".
- A noisy room.

## What to tell us

For each problem, note:
1. What you said (exact words).
2. What the screen showed after **"You said"**: it shows what the app heard and how it understood it.
3. What you expected.

A screenshot helps a lot. Also tell us which browser and device you used, and whether you used a headset.
