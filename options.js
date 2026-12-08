const CORNERS = ['Top right', 'Top left', 'Bottom right', 'Bottom left', 'Top center', 'Bottom center', 'Right middle', 'Left middle'];
const $ = (id) => document.getElementById(id);
const corner = (cls, withDefault) => `<select class="${cls}">${withDefault ? '<option value="-1">Default</option>' : ''}${CORNERS.map((c, i) => `<option value="${i}">${c}</option>`).join('')}</select>`;
const num = (cls, ph) => `<input type="number" class="${cls}" min="0" placeholder="${ph}">`;
$('d').innerHTML = `<label>Corner ${corner('p', false)}</label><label>Button size ${num('s', 32)} px</label><label>Side margin ${num('h', 10)} px</label><label>Top / bottom margin ${num('v', 10)} px</label>`;
const val = (el) => (el.value === '' ? undefined : Number(el.value));
const addRow = (s = { u: '', e: true, i: {} }) => {
  const tr = document.createElement('tr');
  tr.innerHTML = `<td><input type="text" class="u" placeholder="example.com"></td><td><input type="checkbox" class="e"></td><td>${corner('p', true)}</td><td>${num('s', 'default')}</td><td>${num('h', 'default')}</td><td>${num('v', 'default')}</td><td><button class="rm">Remove</button></td>`;
  tr.querySelector('.u').value = s.u || '';
  tr.querySelector('.e').checked = s.e !== false;
  tr.querySelector('.p').value = s.i && s.i.p !== undefined ? s.i.p : -1;
  for (const k of ['s', 'h', 'v']) if (s.i && s.i[k] !== undefined) tr.querySelector('.' + k).value = s.i[k];
  tr.querySelector('.rm').onclick = () => tr.remove();
  $('t').tBodies[0].appendChild(tr);
};
chrome.storage.sync.get(['defaultSettings', 'urlSettings'], (data) => {
  const d = data.defaultSettings || { e: true, i: { p: 0, s: 32, h: 10, v: 10 } };
  $('e').checked = d.e !== false;
  const di = d.i || {};
  document.querySelector('#d .p').value = di.p || 0;
  for (const k of ['s', 'h', 'v']) if (di[k] !== undefined) document.querySelector('#d .' + k).value = di[k];
  (data.urlSettings || []).forEach(addRow);
});
$('add').onclick = () => addRow();
$('save').onclick = () => {
  const dq = (k) => document.querySelector('#d .' + k);
  const defaultSettings = { e: $('e').checked, i: { p: Number(dq('p').value), s: val(dq('s')), h: val(dq('h')), v: val(dq('v')) } };
  const urlSettings = [...document.querySelectorAll('#t tbody tr')].map((tr) => ({ u: tr.querySelector('.u').value.trim(), e: tr.querySelector('.e').checked, i: { p: Number(tr.querySelector('.p').value), s: val(tr.querySelector('.s')), h: val(tr.querySelector('.h')), v: val(tr.querySelector('.v')) } })).filter((s) => s.u);
  chrome.storage.sync.set({ defaultSettings, urlSettings }, () => { $('saved').textContent = 'Saved'; setTimeout(() => ($('saved').textContent = ''), 1500); });
};
