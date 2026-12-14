"""Behavior checks for the deterministic baseline, not a research benchmark."""

import json
import unittest

from models.emotion_detector import EmotionDetector


class DetectorTests(unittest.TestCase):
    def setUp(self):
        self.detector = EmotionDetector()

    def test_supported_cues(self):
        examples = [
            ("I'm demotivated, I want to study but still feel dull.", "demotivated"),
            ("I'm not motivated to start my homework.", "demotivated"),
            ("I feel discouraged but I need to revise.", "demotivated"),
            ("I was demotivated, but now I'm excited.", "happy"),
            ("I miss my family back home.", "sad"),
            ("I can't believe they gave the promotion to someone else", "sad"),
            ("I'm exhausted after my shift", "stressed"),
            ("My mind is racing and I can’t switch off.", "stressed"),
            ("I finally got promoted!", "happy"),
            ("I’m ready for my workout.", "energetic"),
            ("I’m in love with her", "romantic"),
            ("I am furious about the meeting", "angry"),
            ("I was worried, but now I feel relieved.", "calm"),
            ("Earlier I was anxious. I'm at peace now.", "calm"),
            ("I feel stressed right now.", "stressed"),
            ("My friend is happy but I am sad.", "sad"),
            ("I’m overwhelmed. Please play something happy.", "stressed"),
            ("I’m not tired but I am heartbroken.", "sad"),
            ("I can't relax after the news.", "stressed"),
            ("I'm feeling   GREAT!", "happy"),
        ]
        for text, label in examples:
            with self.subTest(text=text):
                result = self.detector.detect(text)
                self.assertEqual(label, result["emotion"])
                self.assertGreaterEqual(result["confidence"], .55)
                self.assertLessEqual(result["confidence"], 1)
                self.assertTrue(result["keywords"])
                self.assertIn(result["keywords"][0], result["reasoning"])
                for phrase in result["keywords"]:
                    self.assertIn(phrase, text)
                self.assertEqual(result, json.loads(json.dumps(result)))

    def test_abstains(self):
        examples = [
            "I'm not demotivated.", "She is demotivated.", "The book is dull.",
            "", "I'm not sad.", "I'm no longer stressed.", "I don’t feel anxious.",
            "I'm not sad or stressed", "She is sad and lonely.", "My brother is stressed.",
            "Are you feeling sad?", "My colleague said “I am angry.”", "Sam is stressed.",
            "I was stressed yesterday.", "Please play a sad song", "I need something calm",
            "I want to feel happy.", "I have a meeting before a deadline.",
            "My mission is to address that saddle.", "I'm happy and sad.",
            "My laptop is running hot", "Love the album!", "My heart monitor arrived.",
        ]
        for text in examples:
            with self.subTest(text=text):
                result = self.detector.detect(text)
                self.assertEqual(result["emotion"], "neutral")
                self.assertLess(result["confidence"], .45)

    def test_intensity_is_local(self):
        mild, plain, strong = [
            self.detector.detect(t)["intensity"] for t in
            ("I'm a bit worried", "I'm worried", "I'm extremely worried")
        ]
        self.assertTrue(0 < mild < plain < strong <= 1)

    def test_no_stale_or_shared_history(self):
        first = self.detector.detect("I’m so stressed", {"summary": "old mood"})
        first["keywords"].clear()
        self.assertEqual(self.detector.detect("I’m so stressed")["keywords"], ["stressed"])
        self.assertEqual(self.detector.detect("It's Monday.")["emotion"], "neutral")


if __name__ == "__main__":
    unittest.main()
