import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from flask import Flask

from app.llm.client import GLMClient, LLMError, PlanningError
from app.routes.pet_restoration import bp


class PetRestorationTests(unittest.TestCase):
    def setUp(self):
        workspace = TemporaryDirectory()
        self.addCleanup(workspace.cleanup)
        self.bundle = Path(workspace.name) / 'bundle'
        media = self.bundle / 'media'
        media.mkdir(parents=True)
        (self.bundle / 'index.html').write_text('<title>Prepared restoration</title>', encoding='utf-8')
        (media / 'profile.json').write_text(json.dumps({
            'source': 'precomputed_local_tangyuan',
            'hero': './media/hero-render.webp',
            'orbit': [f'./media/angle-{index:02}.webp' for index in range(24)],
            'photos': ['./media/photo.webp'],
            'motions': [{'url': './media/actor.glb', 'sourceUrl': './media/comparison.mp4'}],
            'sounds': [{'url': './media/sound.wav'}],
        }), encoding='utf-8')
        (media / 'actor.glb').write_bytes(b'123456789')
        (media / 'not-listed.wav').write_bytes(b'local file')
        templates = Path(workspace.name) / 'templates'
        templates.mkdir()
        (templates / 'pet-restoration-unavailable.html').write_text('Unavailable {{ local_access }}', encoding='utf-8')
        app = Flask(__name__, template_folder=templates)
        app.config.update(TESTING=True, PET_RESTORATION_DEMO_DIR=self.bundle)
        app.register_blueprint(bp)
        self.client = app.test_client()

    def test_local_workflow_and_binary_range(self):
        response = self.client.get('/pet-restoration/')
        self.assertIn(b'Prepared restoration', response.data)
        response.close()
        response = self.client.get('/pet-restoration/media/actor.glb', headers={'Range': 'bytes=0-3'})
        self.assertEqual(response.status_code, 206)
        self.assertEqual(response.data, b'1234')
        self.assertEqual(response.mimetype, 'model/gltf-binary')
        self.assertIn('private', response.cache_control)
        response.close()

    def test_remote_hosts_and_proxies_never_receive_the_bundle(self):
        for remote in ({'base_url': 'http://pait.example'},
                       {'environ_overrides': {'REMOTE_ADDR': '192.0.2.20'}},
                       {'headers': {'X-Forwarded-For': '192.0.2.20'}}):
            with self.subTest(remote=remote):
                self.assertIn(b'Unavailable False', self.client.get('/pet-restoration/', **remote).data)
                self.assertEqual(self.client.get('/pet-restoration/media/actor.glb', **remote).status_code, 404)

    def test_unlisted_assets_and_missing_case(self):
        self.assertEqual(self.client.get('/pet-restoration/media/not-listed.wav').status_code, 404)
        (self.bundle / 'media/profile.json').unlink()
        self.assertIn(b'Unavailable True', self.client.get('/pet-restoration/').data)


class OfflineSiteClientTests(unittest.TestCase):
    def test_unconfigured_calls_fail_without_opening_a_connection(self):
        client = GLMClient('', 'https://model.example', ['test-model'])
        with patch.object(client.session, 'post', side_effect=AssertionError('No AI request should be sent')):
            with self.assertRaisesRegex(LLMError, '未配置'):
                client.chat([])
            with self.assertRaisesRegex(LLMError, '未配置'):
                client.observe_pet_memory(b'picture', 'Describe this pet.')
            with self.assertRaises(PlanningError) as error:
                client.plan_once([])
            self.assertEqual(error.exception.kind, 'auth')
