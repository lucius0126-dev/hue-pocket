"""Protect the shared deployment boundary without requesting live news feeds."""
import importlib.util
from pathlib import Path
import tempfile
import unittest

SPEC = importlib.util.spec_from_file_location(
    'build_site', Path(__file__).resolve().parents[1]/'scripts'/'build_site.py')
build_site = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(build_site)


class WardrobeBuildTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.source = Path(self.temporary.name)/'source'
        self.output = Path(self.temporary.name)/'output'
        self.app = self.source/'wardrobe'
        self.app.mkdir(parents=True)
        self.output.mkdir()
        for name in build_site.WARDROBE_FILES:
            path = self.app/name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(b'test runtime asset')

    def put(self, name, content='test asset'):
        path = self.app/name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding='utf-8')

    def test_copies_runtime_and_allowed_artwork_without_changing_root(self):
        (self.output/'index.html').write_text('Hue Pocket', encoding='utf-8')
        (self.output/'CNAME').write_text('color.bidezato.com', encoding='utf-8')
        self.put('assets/shirt.svg')
        self.put('licenses/onnxruntime.txt')
        self.put('THIRD_PARTY_NOTICES.md')
        build_site.copy_wardrobe(self.source, self.output)
        self.assertEqual((self.output/'index.html').read_text(), 'Hue Pocket')
        self.assertEqual((self.output/'CNAME').read_text(), 'color.bidezato.com')
        for name in build_site.WARDROBE_FILES + [
                'assets/shirt.svg', 'licenses/onnxruntime.txt',
                'THIRD_PARTY_NOTICES.md']:
            self.assertTrue((self.output/'wardrobe'/name).is_file(), name)

    def test_does_not_copy_backups_credentials_or_unreviewed_runtime(self):
        for name in ['.env', 'backup.json', '.openai/hosting.json', 'notes.md',
                     'licenses/secret.json', 'assets/private.txt',
                     'vendor/unreviewed.js', 'models/other.onnx']:
            self.put(name)
        build_site.copy_wardrobe(self.source, self.output)
        self.assertEqual(
            {p.relative_to(self.output/'wardrobe').as_posix()
             for p in (self.output/'wardrobe').rglob('*') if p.is_file()},
            set(build_site.WARDROBE_FILES))

    def test_fails_when_a_required_worker_runtime_or_model_is_missing(self):
        (self.app/'models'/'u2netp.onnx').unlink()
        with self.assertRaisesRegex(ValueError, 'Missing wardrobe runtime asset'):
            build_site.copy_wardrobe(self.source, self.output)

    def test_fails_when_wardrobe_has_not_been_staged(self):
        missing = self.source/'other-site'
        with self.assertRaisesRegex(ValueError, 'Stage the final wardrobe'):
            build_site.copy_wardrobe(missing, self.output)


if __name__ == '__main__':
    unittest.main()
