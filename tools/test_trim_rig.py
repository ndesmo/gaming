import unittest

import trim_rig


class TrimRigTest(unittest.TestCase):
    def test_table_clips_in_first_mention_order(self):
        text = "a: { clip: 'Idle', loop: true },\nb: { clip: 'Walk' },\nc: { clip: 'Idle' },"
        self.assertEqual(trim_rig.table_clips(text), ['Idle', 'Walk'])

    def test_committed_trim_matches_the_source_and_table(self):
        self.assertEqual(trim_rig.main(['--check']), 0)


if __name__ == '__main__':
    unittest.main()
