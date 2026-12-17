import { addScene, api, findScene, newStory, nextScene, normalizeServer, removeScene, serverKey } from './model.js';
import { copyTemplate, templates } from './templates.js';

const byId = (id) => document.getElementById(id);
const editor = byId('editor');
const player = byId('player');
const address = byId('server');
const connectionStatus = byId('connection-status');

let server = '';
let stories = [];
let draft = newStory();
let dirty = false;
let playing;
let busy = false;

function node(tag, value = '', className = '') {
  const element = document.createElement(tag);
  element.textContent = value;
  element.className = className;
  return element;
}

function button(label, action, className = 'outline') {
  const element = node('button', label, className);
  element.type = 'button';
  element.addEventListener('click', action);
  return element;
}

function field(label, control) {
  const wrapper = node('label', label, 'field');
  wrapper.append(control);
  return wrapper;
}

function input(value, maxLength, change, multiline = false) {
  const element = node(multiline ? 'textarea' : 'input');
  element.value = value;
  element.maxLength = maxLength;
  element.required = true;
  element.addEventListener('input', () => {
    change(element.value);
    dirty = true;
  });
  return element;
}

function notify(message = '', error = false) {
  const element = byId('notice');
  element.textContent = message;
  element.hidden = !message;
  element.classList.toggle('error', error);
}

async function task(action) {
  if (busy) return;
  busy = true;
  byId('workspace').inert = true;
  document.querySelector('.library').inert = true;
  byId('connection').inert = true;
  try { await action(); }
  catch (error) { notify(error.message, true); }
  finally {
    byId('workspace').inert = false;
    document.querySelector('.library').inert = false;
    byId('connection').inert = false;
    busy = false;
  }
}

function sceneLabel(scene) {
  return scene.title.trim() || 'Сцена без названия (' + scene.id + ')';
}

function options(select, value, placeholder = 'Выбери сцену') {
  const empty = node('option', placeholder);
  empty.value = '';
  select.replaceChildren(empty);
  for (const scene of draft.scenes) {
    const option = node('option', sceneLabel(scene));
    option.value = scene.id;
    option.dataset.scene = scene.id;
    select.append(option);
  }
  select.value = value;
}

function choiceRow(scene, choice, index) {
  const row = node('div', '', 'choice-row');
  const label = input(choice.label, 100, (value) => { choice.label = value; });
  const target = node('select');
  target.required = true;
  options(target, choice.targetId);
  target.addEventListener('change', () => {
    choice.targetId = target.value;
    dirty = true;
  });
  row.append(field('Текст выбора', label), field('Следующая сцена', target),
    button('Убрать выбор', () => {
      scene.choices.splice(index, 1);
      dirty = true;
      renderEditor();
    }, 'danger'));
  return row;
}

function sceneCard(scene) {
  const card = node('section', '', 'scene');
  const heading = node('h3', sceneLabel(scene));
  const top = node('div', '', 'row');
  const remove = button('Убрать сцену', () => {
    if (!confirm('Убрать сцену и все переходы к ней?')) return;
    removeScene(draft, scene.id);
    dirty = true;
    renderEditor();
  }, 'danger');
  remove.disabled = draft.scenes.length === 1;
  top.append(heading, remove);
  const title = input(scene.title, 100, (value) => {
    scene.title = value;
    heading.textContent = sceneLabel(scene);
    for (const option of editor.querySelectorAll('option[data-scene="' + scene.id + '"]')) {
      option.textContent = sceneLabel(scene);
    }
  });
  const body = input(scene.body, 3000, (value) => { scene.body = value; }, true);
  card.append(top, field('Название сцены', title), field('Текст сцены', body));
  for (const [index, choice] of scene.choices.entries()) card.append(choiceRow(scene, choice, index));
  if (!scene.choices.length) card.append(node('p', 'Финал, пока у сцены нет вариантов выбора.'));
  const add = button('Добавить выбор', () => {
    scene.choices.push({ label: '', targetId: '' });
    dirty = true;
    renderEditor();
  });
  add.disabled = scene.choices.length >= 8;
  card.append(add);
  return card;
}

function renderEditor() {
  byId('title').value = draft.title;
  options(byId('start'), draft.startSceneId);
  byId('scenes').replaceChildren(...draft.scenes.map(sceneCard));
  byId('add-scene').disabled = draft.scenes.length >= 60;
  byId('delete').hidden = !draft.id;
}

function showEditor() {
  player.hidden = true;
  editor.hidden = false;
}

function loadDraft(story, modified = false) {
  draft = story;
  dirty = modified;
  showEditor();
  renderEditor();
  notify();
}

function canReplace() {
  return !dirty || confirm('В редакторе есть несохранённые изменения. Открыть другую историю?');
}

function renderList() {
  const list = byId('stories');
  if (!stories.length) {
    list.replaceChildren(node('li', server ? 'Сохранённых историй пока нет.' : 'Список появится после подключения.'));
    return;
  }
  list.replaceChildren(...stories.map((story) => {
    const item = node('li');
    item.append(button(story.title, () => {
      if (!canReplace()) return;
      task(async () => loadDraft(await api(server, '/api/stories/' + story.id)));
    }));
    return item;
  }));
}

function play(scene) {
  byId('player-story').textContent = playing.title;
  byId('player-scene').textContent = scene.title;
  byId('player-body').textContent = scene.body;
  const choices = scene.choices.map((choice, index) => button(choice.label, () => {
    play(nextScene(playing, scene.id, index));
  }));
  byId('choices').replaceChildren(...(choices.length ? choices : [node('p', 'Конец истории', 'eyebrow')]));
  editor.hidden = true;
  player.hidden = false;
  byId('player-scene').focus();
}

function launch(story) {
  playing = structuredClone(story);
  notify();
  play(findScene(playing, playing.startSceneId));
}

for (const template of templates) {
  const item = node('li');
  item.className = 'template';
  const actions = node('div', '', 'controls');
  const edit = button('В редактор', () => {
    if (canReplace()) loadDraft(copyTemplate(template.key), true);
  });
  const read = button('Пройти', () => launch(copyTemplate(template.key)));
  edit.setAttribute('aria-label', template.story.title + ' — в редактор');
  read.setAttribute('aria-label', template.story.title + ' — пройти');
  actions.append(edit, read);
  item.append(node('h3', template.story.title), actions);
  byId('templates').append(item);
}

byId('connection').addEventListener('submit', (event) => {
  event.preventDefault();
  task(async () => {
    const candidate = normalizeServer(address.value);
    connectionStatus.textContent = 'Проверяем соединение…';
    try {
      const health = await api(candidate, '/health');
      if (health.status !== 'ok') throw new Error('Проверка работоспособности сервера не прошла.');
      const incoming = await api(candidate, '/api/stories');
      if (!Array.isArray(incoming)) throw new Error('Сервер вернул неверный список историй.');
      if (server !== candidate && draft.id) {
        delete draft.id;
        delete draft.updatedAt;
        dirty = true;
      }
      server = candidate;
      stories = incoming;
      address.value = candidate;
      let savedAddress = true;
      try { localStorage.setItem(serverKey, candidate); }
      catch { savedAddress = false; }
      connectionStatus.textContent = 'Подключено к ' + candidate +
        (savedAddress ? '' : '. Браузер заблокировал сохранение адреса.');
      renderList();
      renderEditor();
      notify();
    } catch (error) {
      connectionStatus.textContent = server ? 'Активный сервер: ' + server : 'Соединение отсутствует.';
      throw error;
    }
  });
});

async function refreshAfter(message) {
  notify(message);
  try {
    stories = await api(server, '/api/stories');
    renderList();
  } catch (error) {
    notify(message + ' Список не обновился. Подключись к серверу ещё раз.', true);
  }
}

editor.addEventListener('submit', (event) => {
  event.preventDefault();
  task(async () => {
    if (!server) throw new Error('Сначала подключи сервер.');
    const saved = await api(server, '/api/stories' + (draft.id ? '/' + draft.id : ''),
      draft.id ? 'PUT' : 'POST', draft);
    loadDraft(saved);
    await refreshAfter('История сохранена.');
  });
});

byId('title').addEventListener('input', (event) => {
  draft.title = event.target.value;
  dirty = true;
});
byId('start').addEventListener('change', (event) => {
  draft.startSceneId = event.target.value;
  dirty = true;
});
byId('add-scene').addEventListener('click', () => {
  addScene(draft);
  dirty = true;
  renderEditor();
  byId('scenes').lastElementChild.querySelector('input').focus();
});
byId('new').addEventListener('click', () => {
  if (canReplace()) loadDraft(newStory());
});
byId('preview').addEventListener('click', () => {
  if (editor.reportValidity()) launch(draft);
});
byId('delete').addEventListener('click', () => {
  if (!draft.id || !confirm('Удалить сохранённую историю с сервера?')) return;
  task(async () => {
    await api(server, '/api/stories/' + draft.id, 'DELETE');
    loadDraft(newStory());
    await refreshAfter('История удалена.');
  });
});
byId('restart').addEventListener('click', () => play(findScene(playing, playing.startSceneId)));
byId('back').addEventListener('click', () => {
  showEditor();
  byId('preview').focus();
});

renderEditor();
renderList();
try { address.value = localStorage.getItem(serverKey) ?? ''; }
catch { connectionStatus.textContent = 'Браузер заблокировал чтение сохранённого адреса.'; }
if (address.value) byId('connection').requestSubmit();
