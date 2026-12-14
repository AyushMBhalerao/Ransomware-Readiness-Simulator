// Model output is untrusted. Only formatting survives sanitization; source URLs
// and citation targets are created from the server's retrieved source metadata.
function answerBody(data, turnId) {
  const body = document.createElement('div');
  body.className = 'answer-markdown';
  body.append(DOMPurify.sanitize(marked.parse(data.answer, { breaks: true }), {
    RETURN_DOM_FRAGMENT: true,
    ALLOWED_TAGS: ['p', 'strong', 'em', 'ul', 'ol', 'li', 'pre', 'code', 'blockquote', 'br', 'h3', 'h4'],
    ALLOWED_ATTR: []
  }));
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    if (node.parentElement?.closest('pre,code')) continue;
    const parts = node.data.split(/(\[\d+\])/g);
    if (parts.length === 1) continue;
    node.replaceWith(...parts.map(value => {
      const source = data.sources.find(s => value === '[' + s.citation + ']');
      if (!source) return value;
      const anchor = element('a', value);
      anchor.href = '#citation-' + turnId + '-' + source.citation;
      anchor.addEventListener('click', event => {
        event.preventDefault();
        const target = document.getElementById(anchor.hash.slice(1));
        target.closest('details').open = true;
        target.focus();
      });
      return anchor;
    }));
  }
  return body;
}

function bindAnalyst() {
  const form = document.getElementById('analyst');
  const input = form.elements.question;
  const assessment = form.elements.assessment_id;
  const output = document.getElementById('analystOutput');
  const clear = document.getElementById('clearChat');
  const send = document.getElementById('sendQuestion');
  const scroll = document.getElementById('chatScroll');
  const owner = apiClient.getUser()?.id;
  // Account switches affect every tab sharing localStorage.
  window.addEventListener('storage', event => {
    if (event.key === 'rra_user' || event.key === 'rra_jwt_token' || event.key === null) {
      output.replaceChildren();
      sessionStorage.removeItem('readinessChat');
      location.reload();
    }
  });
  let turns = [];
  let busy = false;
  let pendingTurn;
  try {
    const saved = JSON.parse(sessionStorage.getItem('readinessChat'));
    if (owner && saved?.owner === owner && Array.isArray(saved.turns)) turns = saved.turns;
  } catch { /* An empty or stale browser session starts a new conversation. */ }
  function save() {
    if (!owner) return;
    try { sessionStorage.setItem('readinessChat', JSON.stringify({ owner, turns })); } catch { /* Storage can be disabled. */ }
  }
  function button(label, action) {
    const node = element('button', label);
    node.type = 'button';
    node.className = 'quiet-button';
    node.addEventListener('click', action);
    return node;
  }
  function message(label, style) {
    const node = element('article', '');
    node.className = 'chat-message ' + style;
    node.append(element('h4', label));
    output.append(node);
    return node;
  }
  function render() {
    output.replaceChildren();
    document.getElementById('chatWelcome').hidden = turns.length > 0;
    clear.disabled = busy || !turns.length;
    send.disabled = busy;
    assessment.disabled = busy;
    for (const [i, turn] of turns.entries()) {
      const user = message(turn.assessmentLabel ? 'You · ' + turn.assessmentLabel : 'You', 'user');
      user.append(element('p', turn.question));
      const data = turn.response;
      const labels = { rag: 'Local model answer', retrieval_only: 'Retrieved guidance', insufficient_evidence: 'Insufficient evidence' };
      const assistant = message(data ? labels[data.mode] : 'Security assistant', 'assistant');
      if (data) {
        if (data.notice) assistant.append(element('small', data.notice));
        assistant.append(answerBody(data, i));
        if (data.sources.length) {
          const details = element('details', '');
          details.append(element('summary', data.sources.length === 1 ? '1 source' : data.sources.length + ' sources'));
          for (const s of data.sources) {
            const item = element('div', '');
            item.id = 'citation-' + i + '-' + s.citation;
            item.tabIndex = -1;
            const title = element(s.url?.startsWith('https://') ? 'a' : 'strong', '[' + s.citation + '] ' + s.title);
            if (title.tagName === 'A') { title.href = s.url; title.target = '_blank'; title.rel = 'noopener noreferrer'; }
            item.append(title, element('p', s.text));
            details.append(item);
          }
          assistant.append(details);
        }
        assistant.append(button('Copy response', async event => {
          try { await navigator.clipboard.writeText(data.answer); event.target.textContent = 'Copied'; }
          catch { event.target.textContent = 'Clipboard unavailable'; }
        }));
      } else if (busy && turn === pendingTurn) {
        const thinking = element('p', 'Searching sources and preparing an answer…');
        thinking.className = 'thinking';
        assistant.append(thinking);
      } else {
        assistant.append(element('p', turn.error || 'The request was interrupted.'));
        const retry = button('Retry question', () => submit(turn.question, turn.assessmentId, turn.assessmentLabel, i));
        retry.disabled = busy;
        assistant.append(retry);
      }
    }
    scroll.scrollTop = scroll.scrollHeight;
  }
  async function status() {
    const badge = document.getElementById('modelStatus');
    try {
      const { data } = await apiClient.request('/intelligence/analyst/status');
      badge.textContent = data.available ? 'Local model online' : 'Local model unavailable';
      badge.classList.toggle('online', data.available);
    } catch {
      badge.textContent = 'Model status unavailable';
      badge.classList.remove('online');
    }
  }
  async function submit(question, assessmentId, assessmentLabel, retryIndex) {
    if (busy || question.trim().length < 3) return;
    busy = true;
    const retry = retryIndex !== undefined;
    const turn = retry ? turns[retryIndex] : { question: question.trim(), assessmentId, assessmentLabel };
    const prior = turns.slice(0, retry ? retryIndex : turns.length).findLast(t => t.response && t.assessmentId === assessmentId);
    pendingTurn = turn;
    delete turn.error;
    if (!retry) { turns.push(turn); turns = turns.slice(-25); input.value = ''; }
    save();
    render();
    try {
      const payload = { question: turn.question };
      if (assessmentId) payload.assessment_id = assessmentId;
      if (prior) payload.previous_question = prior.question.slice(0, 500);
      const { data } = await apiClient.request('/intelligence/analyst', { method: 'POST', body: JSON.stringify(payload) });
      turn.response = data;
    } catch (error) { turn.error = error.message; }
    finally { busy = false; save(); render(); input.focus({ preventScroll: true }); status(); }
  }
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (input.value.trim().length < 3) { input.setCustomValidity('Enter at least three characters.'); input.reportValidity(); return; }
    submit(input.value, Number(assessment.value) || null, assessment.value ? assessment.selectedOptions[0].textContent : '');
  });
  input.addEventListener('input', () => input.setCustomValidity(''));
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); form.requestSubmit(); }
  });
  for (const suggestion of document.querySelectorAll('.suggestions button')) {
    suggestion.addEventListener('click', () => { input.value = suggestion.textContent; input.setCustomValidity(''); form.requestSubmit(); });
  }
  clear.addEventListener('click', () => { turns = []; save(); render(); input.focus(); });
  apiClient.assessments.list().then(({ data }) => {
    for (const item of data.assessments) assessment.add(new Option(item.title + ' · ' + item.organization_name, item.id));
  }).catch(() => { assessment.options[0].textContent = 'General guidance · assessments unavailable'; });
  status();
  window.addEventListener('focus', status);
  render();
}
