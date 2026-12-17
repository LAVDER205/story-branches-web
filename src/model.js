export const serverKey = 'story-branches.server.v1';

export function normalizeServer(value) {
  const input = value.trim();
  if (!input) throw new Error('Введи адрес сервера.');
  const url = new URL(input.includes('://') ? input : 'http://' + input);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash) {
    throw new Error('Укажи адрес без пути, например http://127.0.0.1:8080.');
  }
  if (url.protocol === 'http:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    throw new Error('Для удалённого сервера укажи HTTPS. Для локального используй 127.0.0.1.');
  }
  return url.origin;
}

export function newStory() {
  const story = { title: '', startSceneId: '', scenes: [] };
  addScene(story);
  return story;
}

export function addScene(story) {
  if (story.scenes.length >= 60) throw new Error('В одной истории допустимо до 60 сцен.');
  const keys = new Set(story.scenes.map(({ id }) => id));
  let index = 1;
  while (keys.has('scene-' + index)) index++;
  const scene = { id: 'scene-' + index, title: '', body: '', choices: [] };
  story.scenes.push(scene);
  if (!story.startSceneId) story.startSceneId = scene.id;
  return scene;
}

export function removeScene(story, id) {
  if (story.scenes.length <= 1) throw new Error('В истории должна остаться хотя бы одна сцена.');
  story.scenes = story.scenes.filter((scene) => scene.id !== id);
  for (const scene of story.scenes) {
    scene.choices = scene.choices.filter((choice) => choice.targetId !== id);
  }
  if (story.startSceneId === id) story.startSceneId = story.scenes[0].id;
}

export function findScene(story, id) {
  const scene = story.scenes.find((item) => item.id === id);
  if (!scene) throw new Error('Сцена отсутствует в истории.');
  return scene;
}

export function nextScene(story, sceneId, index) {
  const choice = findScene(story, sceneId).choices[index];
  if (!choice) throw new Error('У этой сцены нет такого варианта выбора.');
  return findScene(story, choice.targetId);
}

export async function api(base, path, method = 'GET', body) {
  const options = { method, signal: AbortSignal.timeout(12000) };
  if (body !== undefined) {
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(body);
  }
  let response;
  try {
    response = await fetch(base + path, options);
  } catch {
    throw new Error('Сервер недоступен. Проверь адрес, запуск контейнера и разрешение браузера на доступ к локальной сети.');
  }
  if (response.status === 204) return;
  const type = response.headers.get('Content-Type') ?? '';
  if (!type.includes('application/json')) throw new Error('По этому адресу нет JSON API историй.');
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? 'Ошибка HTTP ' + response.status);
  return data;
}
