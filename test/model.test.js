import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addScene, api, newStory, nextScene, normalizeServer, removeScene } from '../src/model.js';
import { copyTemplate, templates } from '../src/templates.js';

test('принимает loopback и HTTPS, нормализует завершающий слеш', () => {
  assert.equal(normalizeServer(' localhost:8080 '), 'http://localhost:8080');
  assert.equal(normalizeServer('https://api.example.org/'), 'https://api.example.org');
});

test('отклоняет посторонние схемы, путь, параметры, пароль и удалённый HTTP', () => {
  for (const value of ['', 'file:///tmp/story', 'localhost:8080/api', 'localhost:8080?q=1',
    'https://name:password@example.org', 'http://example.org']) {
    assert.throws(() => normalizeServer(value), Error);
  }
});

test('удаление сцены чистит входящие связи и обновляет старт', () => {
  const story = newStory();
  const first = story.scenes[0];
  const second = addScene(story);
  second.choices = [{ label: 'Назад', targetId: first.id }];
  removeScene(story, first.id);
  assert.equal(story.startSceneId, second.id);
  assert.deepEqual(story.scenes[0].choices, []);
  assert.throws(() => removeScene(story, second.id), /хотя бы одна/);
});

test('выбор ведёт в заданную сцену, финал не содержит переходов', () => {
  const story = copyTemplate('fog');
  const tower = nextScene(story, story.startSceneId, 0);
  assert.equal(tower.id, 'tower');
  const ending = nextScene(story, tower.id, 0);
  assert.equal(ending.id, 'dawn');
  assert.throws(() => nextScene(story, ending.id, 0), /нет такого/);
});

test('каждая заготовка имеет два достижимых финала и копируется без изменения оригинала', () => {
  for (const { key, story: source } of templates) {
    const story = copyTemplate(key);
    story.scenes[0].title = 'Изменено';
    assert.notEqual(source.scenes[0].title, story.scenes[0].title);
    const visited = new Set();
    const pending = [story.startSceneId];
    const endings = [];
    while (pending.length) {
      const id = pending.pop();
      if (visited.has(id)) continue;
      visited.add(id);
      const scene = story.scenes.find((item) => item.id === id);
      assert.ok(scene, id);
      if (scene.choices.length === 0) endings.push(id);
      pending.push(...scene.choices.map((choice) => choice.targetId));
    }
    assert.equal(visited.size, story.scenes.length);
    assert.equal(endings.length, 2);
  }
});

test('клиент отправляет JSON, возвращает ошибки сервера и обрабатывает 204', async (t) => {
  const fake = t.mock.method(globalThis, 'fetch', async () => Response.json({ error: 'Ошибка графа' }, { status: 400 }));
  await assert.rejects(api('http://localhost:8080', '/api/stories', 'POST', { title: 'История' }), /Ошибка графа/);
  const [url, options] = fake.mock.calls[0].arguments;
  assert.equal(url, 'http://localhost:8080/api/stories');
  assert.equal(options.method, 'POST');
  assert.equal(options.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(options.body), { title: 'История' });
  fake.mock.mockImplementation(async () => new Response(null, { status: 204 }));
  assert.equal(await api('http://localhost:8080', '/api/stories/id', 'DELETE'), undefined);
});
