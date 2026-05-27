# Product Spec: AI-Assisted Early Reading Practice App

## 1. Product summary

We are building a simple, voice-enabled reading practice app for a preschool-aged learner who already knows the alphabet song and letter names, but is still learning how letters map to sounds and how those sounds blend into words.

The app should feel like a friendly, responsive reading buddy. It should let the child practice with a parent or independently, while still following a structured phonics progression. The interface should be extremely simple, but the experience should feel dynamic: the child can hear sounds, see letters highlighted, blend sounds together, try reading aloud, get realtime feedback, and ask to practice words they are curious about.

The central product goal is:

> Help a young learner move from “I know the alphabet” to “I can hear, say, blend, and read simple words,” with enough guidance that they can practice independently.

---

## 2. Vision

Most early reading apps either feel rigid and worksheet-like, or they require an adult to sit beside the child and guide each interaction. We want to create something that feels closer to a patient, playful reading coach.

The child should be able to say:

> “I want to try this by myself.”

And the app should be able to support that safely and effectively.

The app should not replace a parent, teacher, or literacy expert. Instead, it should create more high-quality practice moments between adult-guided sessions.

---

## 3. Target users

### Primary learner

A preschool or early-kindergarten learner who:

* Can recite the alphabet.
* Recognizes some or most letters.
* Is still learning individual letter sounds.
* Is beginning to blend sounds into simple words.
* Benefits from repetition, encouragement, and immediate feedback.
* Wants autonomy and may want to practice when an adult is not actively helping.

### Parent or caregiver

An adult who:

* Wants to help the child build early reading confidence.
* Wants practice to be grounded in phonics, not guessing or memorization.
* Wants to review what the child practiced.
* Wants the child to have safe, independent practice opportunities.
* May use the app together with the child at first, then gradually let the child use it alone.

### Prototype users

For the initial prototype, the app will be tested only by adults. Child use will not happen until proper privacy, safety, parental account, data retention, and compliance procedures are in place.

---

## 4. Core problem

The child knows the alphabet as a sequence, but has not yet fully internalized that:

* Letters represent sounds.
* Sounds can be blended together.
* Words can be decoded rather than guessed.
* The same letter-sound patterns appear across many words.

Existing apps can help, but many depend on an adult to provide correction, encouragement, pacing, and adaptation. When the child wants to practice independently, the app should be able to provide enough support to keep the practice useful, structured, and positive.

---

## 5. Desired learning outcome

The app should help the learner progress through these stages:

1. **Recognize letters.**
2. **Associate letters with sounds.**
3. **Hear and repeat individual sounds.**
4. **Blend two sounds together.**
5. **Blend simple words, especially short-vowel words.**
6. **Read simple decodable words independently.**
7. **Transfer a learned pattern to new words.**
8. **Build confidence and motivation to keep practicing.**

A successful session is not just the child repeating a word after hearing it. A successful session means the child is gradually learning how to decode and blend words independently.

---

## 6. Product principles

### Simple on the surface, structured underneath

The child-facing interface should be minimal: one word, one clear action, one friendly prompt at a time. The complexity should live in the progression logic, scoring, feedback, and lesson planning.

### Phonics-first

The app should teach reading through sounds, blending, and decodable word patterns. It should avoid encouraging guessing based on pictures, memorization alone, or unrelated conversation.

### Child-led but bounded

The child should be able to ask for words, repeat activities, skip ahead in limited ways, or say “I want to try this one.” But the app should decide whether a requested word is appropriate for the current learning level.

### Encouraging, not evaluative

Feedback should be warm and brief. The app should avoid making the learner feel tested or judged. It should normalize retries.

Example tone:

> “That was close. Let’s try the first sound together.”

Not:

> “Incorrect.”

### Mastery through transfer

The app should not mark a skill as mastered just because the child repeated one word correctly. It should look for success across related words and patterns.

For example, reading `cat` once is not enough. The learner should also practice related words like `mat`, `sat`, `pat`, `tap`, or `cap`.

### Independence with guardrails

The app should help the child continue practicing without a parent actively present, but it should not become an open-ended chatbot. It should stay focused on reading practice.

---

## 7. Core experience

### 7.1 Start a practice session

The learner starts a session and is greeted by a friendly reading buddy.

The app selects an appropriate activity based on the learner’s current progression.

Example:

> “Let’s practice a word. This one is `mat`.”

The screen shows a large, clear word card:

```text
m   a   t
```

The learner can listen, blend, or try reading.

---

### 7.2 Hear individual sounds

The app should help the learner hear the sounds represented by each letter or grapheme.

For simple words, the app may highlight each letter as the sound is played:

```text
m   a   t
↑
```

Then:

```text
m   a   t
    ↑
```

Then:

```text
m   a   t
        ↑
```

The app should avoid teaching distorted sounds where possible. For example, it should avoid turning `/t/` into “tuh” or `/k/` into “kuh” when that makes blending harder.

---

### 7.3 Blend sounds together

The app should include a tactile blending interaction, such as a slider.

For `mat`, the learner can drag across the word:

```text
m       →       ma       →       mat
```

As the slider moves:

* The relevant letters highlight.
* The app plays or demonstrates the corresponding sound or blend.
* The learner sees that the word is built from sounds.

This should feel playful and exploratory, not like a quiz.

---

### 7.4 Try reading aloud

The app asks the learner to try reading the word.

Example:

> “Your turn. Read the word.”

The learner says the word aloud.

The app listens and responds with realtime feedback:

* If correct: brief celebration and progression.
* If close: encouragement and a hint.
* If unclear: ask for one retry.
* If still unclear: switch to “let’s say it together.”

Example feedback:

> “You read `mat`. Nice job.”

Or:

> “That was close. Let’s start with the first sound.”

---

### 7.5 Give hints

Hints should be small and targeted.

Possible hint levels:

1. Highlight the first letter.
2. Play the first sound.
3. Blend the first two sounds.
4. Model the whole word.
5. Read it together.

The app should not jump immediately to the full answer unless needed.

---

### 7.6 Progress to the next activity

After a successful attempt, the app should choose the next activity based on the learner’s current skills.

Progression should feel natural:

```text
m
a
t
am
at
mat
sat
Sam
tap
pat
cat
```

The app should revisit older skills occasionally, especially if the learner struggled.

---

### 7.7 Let the learner request words

The learner should be able to ask for a word.

Example:

> “Can I try dinosaur?”

The app should respond warmly, but should not automatically teach every requested word.

Possible outcomes:

#### The word is appropriate

The app shows the word and creates a practice activity.

Example:

> “Great choice. Let’s try `dog`.”

#### The word is too advanced

The app saves or acknowledges the word and redirects to an easier related choice.

Example:

> “Dinosaur is a big word for later. Want to try `dog`, `dig`, or `dad`?”

#### The word is unsupported or inappropriate

The app gently redirects back to reading practice.

The child should feel heard, but the curriculum should remain structured.

---

## 8. Main product modes

### 8.1 Guided practice mode

This is the default mode.

The app chooses the next appropriate activity, walks the learner through it, listens to their attempt, gives feedback, and advances when ready.

This mode should be usable with or without an adult present.

---

### 8.2 Word explorer mode

The learner can ask to practice a word they are curious about.

The app decides whether that word is:

* Decodable now.
* Too advanced but worth saving.
* Better replaced with a simpler alternative.
* Not appropriate for the app.

This mode supports curiosity without sacrificing the learning progression.

---

### 8.3 Adult review mode

The parent or adult tester can review:

* Which words were practiced.
* Which sounds or patterns were easy.
* Which sounds or patterns were hard.
* Whether the learner needed hints.
* What words the learner asked to try.
* Suggested next practice areas.

This should be simple and encouraging, not a high-pressure performance dashboard.

Example summary:

> Today’s practice focused on short `a` words. `mat` and `sat` were read independently. `cat` needed a first-sound hint. Suggested next practice: `cap`, `tap`, and `pat`.

---

## 9. Learning progression

The app should start with a small, controlled progression.

### Early progression

1. Letter sounds for a small set of high-utility letters.
2. Simple vowel-consonant combinations.
3. Continuous sounds that are easier to stretch.
4. Simple CVC words.
5. Short-vowel word families.
6. Transfer to new but similar words.

Example early sequence:

```text
m
s
t
a
am
at
mat
sat
Sam
tap
pat
cat
cap
map
```

### Later progression

Once the early experience works, the app can expand into:

* More short vowels.
* More consonants.
* Digraphs like `sh`, `ch`, `th`.
* Blends like `st`, `fl`, `br`.
* Magic-e words.
* Vowel teams.
* Irregular high-frequency words.
* Simple sentences.

The app should grow carefully. The first version should prove that the realtime coaching loop works for simple words.

---

## 10. Voice coach behavior

The reading buddy should feel:

* Warm.
* Patient.
* Playful.
* Brief.
* Focused.
* Encouraging.
* Consistent.

The coach should not over-talk. For young learners, most spoken turns should be one short sentence.

Good examples:

> “Let’s try this word.”

> “Touch Listen to hear the sounds.”

> “Your turn.”

> “That was close. Let’s try the first sound.”

> “You read it.”

Poor examples:

> “Excellent work decoding that phoneme-grapheme correspondence.”

> “Let me explain the full rule behind short vowels.”

> “Would you like to discuss another topic?”

The coach should stay inside the reading activity.

---

## 11. Child-facing interface

The interface should be designed around attention, clarity, and autonomy.

### Requirements

The main screen should have:

* One large word or sound at a time.
* Large touch targets.
* Minimal text.
* Clear highlighting.
* A simple listen action.
* A simple speaking action.
* A simple blending interaction.
* Gentle visual feedback.

### Avoid

* Busy dashboards.
* Too many buttons.
* Reward systems that distract from reading.
* Long instructions.
* Open-ended chat UI.
* Complex menus.
* Parent-only controls visible to the child.

The child should always know what to do next.

---

## 12. Feedback model

The app should use a small number of feedback states.

### Correct

The learner read the word clearly enough.

Response:

> “You read `mat`. Nice job.”

### Close

The learner was near the target, but may have missed a sound or blended incorrectly.

Response:

> “That was close. Let’s try the sounds together.”

### Unclear

The app could not confidently understand the attempt.

Response:

> “I had trouble hearing. Try one more time.”

### Needs help

The learner is stuck or repeatedly misses the word.

Response:

> “Let’s start with the first sound.”

The app should avoid negative labels. The learner should feel like every attempt is part of practice.

---

## 13. Mastery model

The app should track progress by skills, not just by individual words.

Example skills:

* Knows the `/m/` sound.
* Knows the short `a` sound.
* Can blend two sounds.
* Can read short `a` CVC words.
* Can read words starting with a stop consonant.
* Can transfer a pattern to a new word.

A skill should become stronger when the learner succeeds independently across different examples.

A skill should not be considered mastered after one successful repetition.

---

## 14. Personalization

The app should adapt based on:

* Which sounds the learner recognizes.
* Which sounds the learner confuses.
* Which words require hints.
* Which words are read independently.
* Which patterns transfer successfully.
* Which requested words reveal curiosity or motivation.

Personalization should stay focused on reading development, not general personality profiling.

---

## 15. Privacy and safety principles

Even though the prototype will be adult-only, the product should be designed with child privacy in mind from the beginning.

The eventual child-safe version should follow these principles:

* No child account required.
* Parent or caregiver owns the account.
* No unnecessary personal information.
* No open-ended data collection.
* No raw audio storage by default.
* No third-party analytics in child mode unless properly reviewed.
* No open-ended chatbot behavior.
* Strong parental controls.
* Clear adult-facing disclosures.
* Appropriate data retention and deletion policies.
* Proper review before any real child use.

The app should be designed so that safety and privacy are not bolted on later.

---

## 16. Prototype scope

The first prototype should prove the core experience, not the full curriculum.

### In scope

* Adult-tested local prototype.
* Simple web interface.
* Voice-based reading buddy.
* Letter-sound practice.
* Simple blending interaction.
* Short `a` CVC words.
* Realtime listening and feedback.
* Basic progression.
* Custom word request handling.
* Generated audio for sounds, blends, words, and coach prompts.
* Practice history for adult review.
* Clear debug visibility for the team.

### Out of scope

* Real child testing.
* App Store release.
* iOS app.
* Full curriculum.
* Human-recorded audio library.
* Perfect pronunciation scoring.
* Parent account system.
* Compliance-ready privacy implementation.
* Long-term analytics.
* General-purpose chat.
* Gamified economy or rewards store.

---

## 17. Prototype success criteria

The prototype is successful if an adult tester can complete this flow:

1. Start a practice session.
2. Hear a friendly reading coach.
3. See a simple word such as `mat`.
4. Use the slider to hear and see the sounds blend.
5. Read the word aloud.
6. Receive appropriate feedback.
7. Advance to another word.
8. Ask to try a custom word.
9. See the app either support that word or redirect to an appropriate easier word.
10. Review what happened in the session.

The most important validation question:

> Does the experience feel like a responsive reading buddy while still staying grounded in structured phonics practice?

---

## 18. Design success criteria

The design is successful if:

* The child-facing screen is understandable without reading instructions.
* The learner always has one obvious next action.
* The app feels calm and focused.
* The voice coach does not dominate the experience.
* The visual highlighting matches the audio.
* The blending interaction feels satisfying.
* Feedback feels encouraging rather than corrective.
* The app supports independence without becoming unbounded.

---

## 19. Engineering success criteria

At a product level, engineering should enable:

* Low-latency voice interaction.
* Reliable session state.
* Consistent lesson progression.
* Reusable word and sound plans.
* Cached generated audio.
* Clear separation between the coach’s conversational behavior and the app’s learning rules.
* Easy inspection of what the app decided and why.
* Fast iteration during adult testing.

The implementation details can evolve, but the app should always preserve the distinction between:

```text
The coach speaks and encourages.
The product decides what should be taught next.
```

---

## 20. Key risks and open questions

### Voice feedback quality

Can the app reliably understand short spoken attempts, especially simple one-word answers?

For adult testing, this should be validated early. For child use, it will need more careful testing.

### Generated phonics audio quality

Can generated speech produce sufficiently accurate letter sounds, blends, and word examples?

If not, the product may eventually need human-recorded or expert-reviewed audio assets.

### Over-assistance

If the app gives too much modeling, the learner may repeat rather than decode.

The app should balance help with independent attempts.

### Too much conversation

A realtime voice agent could become distracting if it talks too much.

The coach should be deliberately brief.

### Custom word complexity

Children may request words that are too hard, irregular, silly, or unrelated.

The app should acknowledge curiosity while redirecting to useful practice.

### Measuring mastery

The app must avoid overestimating learning based on a few successful repetitions.

Mastery should be based on repeated, independent success across related words and patterns.

---

## 21. Product north star

The north star is not “time spent in app.”

The north star is:

> The learner independently practices decoding and blending, becomes more confident with letter sounds, and gradually reads simple words with less help.

A strong version of the app should make a child feel:

> “I can try reading this.”

And make a parent feel:

> “This is safe, structured practice that reinforces what we are teaching.”

