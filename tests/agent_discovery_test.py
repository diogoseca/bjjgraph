"""Exercise the exported reading surface with built-HTML fixtures (stdlib only)."""
import json
from pathlib import Path
import sys
import tempfile
import unittest
from urllib.parse import urlsplit, unquote
from urllib.robotparser import RobotFileParser
import xml.etree.ElementTree as ET

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from regenerate_agent_discovery import generate, ROOT
from _indexnow import key_file
from check_redirect_limits import Routes


class DiscoveryTest(unittest.TestCase):
    def test_published_article_export_and_root_discovery(self):
        with tempfile.TemporaryDirectory() as directory:
            public = Path(directory)
            (public / "Positions").mkdir()
            (public / "index.html").write_text('<title>BJJ Graph</title><article><h2>Study after class</h2><p>Free study tools.</p></article>')
            (public / "Positions/Mount.html").write_text('''<title>Mount</title>
            <nav>do not export navigation<svg><title>Search</title></svg></nav><article><h2>Escapes<a aria-hidden="true" href="#escapes">icon</a></h2>
            <p>Read <a href="../Learning">learning articles</a> &amp; <strong>practice</strong>.</p>
            <table><thead><tr><th>Option</th><th>Outcome</th></tr></thead><tbody><tr><td>Bridge</td><td>Guard</td></tr></tbody></table>
            <ul><li>Frame<ul><li>Then move</li></ul></li></ul>
            <p>Affiliate disclosure remains visible. <a href="https://example.com/course?ref=fixture">Course</a></p>
            <script>secret script</script><div hidden>hidden</div></article><footer>do not export footer</footer>''')
            (public / "Game-Over.html").write_text('<meta name="robots" content="noindex, follow"><article>Not public</article>')
            (public / "sitemap.xml").write_text('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + ''.join(f'<url><loc>https://bjjgraph.org/{p}</loc></url>' for p in ('', 'Positions/Mount', 'Game-Over')) + '</urlset>')
            generate(public)
            self.assertIn('User-agent:', (public / 'robots.txt').read_text())
            # INDEXNOW1 (v1.393.2): the key at the ROOT, byte for byte; a key under /static/ vouches for no page.
            key = key_file(ROOT / 'source/quartz/static')
            self.assertEqual((public / key.name).read_bytes(), key.read_bytes())
            article = (public / 'markdown/Positions/Mount.md').read_text()
            for part in ('## Escapes', 'https://bjjgraph.org/Learning', '**practice**', '| Option | Outcome |', '| Bridge | Guard |', 'Then move', 'Affiliate disclosure', 'https://example.com/course?ref=fixture'):
                self.assertIn(part, article)
            for part in ('secret script', 'do not export', 'icon', 'hidden'):
                self.assertNotIn(part, article)
            self.assertNotIn('Game-Over', (public / 'sitemap.xml').read_text())
            records = json.loads((public / 'site-index.json').read_text())['pages']
            self.assertEqual(len(records), 2)
            self.assertEqual(records[1]['title'], 'Mount')
            self.assertTrue(article.startswith('# Mount\n'))
            for record in records:
                self.assertTrue((public / unquote(urlsplit(record['markdown']).path).lstrip('/')).is_file())
            catalog = json.loads((public / '.well-known/api-catalog').read_text())
            self.assertIn('service-desc', catalog['linkset'][0])
            schema = json.loads((public / 'openapi.json').read_text())
            self.assertEqual(schema['security'], [])
            self.assertTrue(all(set(item) == {'get'} for item in schema['paths'].values()))
            routes = json.loads((public / '_routes.json').read_text())
            # v1.408.0: the plan's three Functions are derived like every other route (switched off by PLAN_ON).
            for path in ('/', '/Positions', '/Positions/*', '/l/*', '/unsubscribe', '/api/plan/config', '/api/plan/webhook', '/api/plan/manage'):
                self.assertIn(path, routes['include'])
            self.assertNotIn('/*', routes['include'])
            # A rerun cannot leave an old article available after it becomes noindex.
            (public / 'Positions/Mount.html').write_text('<meta name="robots" content="noindex"><article>Private now</article>')
            generate(public)
            self.assertFalse((public / 'markdown/Positions/Mount.md').exists())

    def test_the_root_pages_are_exported_and_routed(self):
        """v1.420.0: terms, privacy and contact are named by hand in three places (here two; the middleware's is in
        agent_discovery.test.mjs). An unknown root page is neither exported nor routed."""
        roots = ('contact', 'privacy', 'terms')
        with tempfile.TemporaryDirectory() as directory:
            public = Path(directory)
            for name in ('index', 'other', *roots):
                (public / f'{name}.html').write_text(f'<title>{name}</title><article><p>The {name} page.</p></article>')
            (public / 'sitemap.xml').write_text('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + ''.join(f'<url><loc>https://bjjgraph.org/{p}</loc></url>' for p in ('', 'other', *roots)) + '</urlset>')
            generate(public)
            self.assertEqual({p.stem for p in (public / 'markdown').glob('*.md')}, {'index', *roots})
            routed = set(json.loads((public / '_routes.json').read_text())['include'])
        gate = set(Routes.from_source().include)
        for include in (routed, gate):
            self.assertEqual({p for p in include if p.strip('/') in ('other', *roots)}, {f'/{r}' for r in roots})
        self.assertLessEqual(gate, routed)

    def test_all_retrieval_bots_share_public_access_and_exclusions(self):
        robots = RobotFileParser()
        robots.parse((ROOT / 'source/quartz/static/robots.txt').read_text().splitlines())
        for bot in ('Googlebot', 'bingbot', 'OAI-SearchBot', 'ChatGPT-User', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'unknown'):
            for path in ('/', '/Positions/Mount', '/markdown/Positions/Mount.md', '/prescript.js', '/static/og-image.png', '/static/neural/app/neural.css', '/static/neural/app/neural.css?v=1'):
                self.assertTrue(robots.can_fetch(bot, path), (bot, path))
            # The app's folder is refused, but for neural.css above. This parser takes the first match in file order, not the
            # longest (RFC 9309), so it also holds that the Allow stands before the Disallow (tests/robots_rules.test.mjs).
            for path in ('/private/profile', '/dev/screens', '/l/abc', '/unsubscribe?token=x', '/static/neural/app/neural.js', '/static/neural/graph-data.json'):
                self.assertFalse(robots.can_fetch(bot, path), (bot, path))


if __name__ == '__main__':
    unittest.main()
