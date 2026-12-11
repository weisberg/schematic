"use strict";

/* Rapid capture is a draft: no nodes or history entries are created until the
   entire batch is valid and the original destination is still writable. */
function readMindMapCapture(text){
  const titles = [];
  for (const [i,raw] of text.split(/\r\n|[\r\n]/).entries()){
    const title = raw.trim();
    if (!title) continue;
    if (title.length > MIND_MAP_TOPIC_MAX)
      return {titles,error:`Line ${i+1} is too long. Use at most ${MIND_MAP_TOPIC_MAX} characters per idea.`};
    if (titles.length === MIND_MAP_CAPTURE_MAX)
      return {titles,error:`Add at most ${MIND_MAP_CAPTURE_MAX} ideas at a time.`};
    titles.push(title);
  }
  return {titles,error:""};
}

function openMindMapCapture(node = singleSelectedNode()){
  const existing = document.getElementById("mindMapCapture");
  if (existing){ existing.querySelector("textarea").focus(); return true; }
  if (!canAddMindMapTopics(node)) return false;
  closeInlineEditor(true);
  const targetId = node.id, pageId = state.activePageId, opener = document.activeElement;
  const dialog = document.createElement("dialog");
  dialog.id = "mindMapCapture";
  dialog.className = "tree-studio map-capture";
  dialog.setAttribute("aria-modal","true");
  dialog.setAttribute("aria-labelledby","mindMapCaptureHeading");
  dialog.setAttribute("aria-describedby","mindMapCaptureIntro");
  dialog.innerHTML = `
    <div class="ts-head"><div><h2 id="mindMapCaptureHeading">Capture ideas</h2>
      <p class="ts-intro" id="mindMapCaptureIntro">Each line becomes a subtopic of <strong data-target></strong>.</p></div></div>
    <div class="ts-body ts-compose-grid">
      <label class="ts-field"><span class="ts-label">Ideas, one per line</span>
        <textarea id="mindMapCaptureIdeas" rows="7" aria-describedby="mindMapCaptureStatus" placeholder="Type or paste your ideas…"></textarea></label>
      <section class="ts-preview" aria-label="Branch preview"><h3 class="ts-section-title">Branch preview</h3>
        <p class="map-capture-root" data-target></p><ul class="map-capture-children"></ul>
        <p class="ts-help" data-empty>New subtopics will appear here.</p></section>
    </div>
    <div class="ts-footer"><div class="ts-footer-actions">
      <p id="mindMapCaptureStatus" class="ts-summary" role="status" aria-live="polite" aria-atomic="true"></p>
      <div class="ts-inline"><button type="button" id="mindMapCaptureCancel">Cancel</button>
        <button type="button" class="primary" id="mindMapCaptureApply">Add ideas</button></div>
    </div></div>`;
  for (const el of dialog.querySelectorAll("[data-target]")) el.textContent = node.title || "Untitled topic";
  const input = dialog.querySelector("textarea"), submit = dialog.querySelector("#mindMapCaptureApply");
  const cancel = dialog.querySelector("#mindMapCaptureCancel"), status = dialog.querySelector('[role="status"]');
  const children = dialog.querySelector("ul"), empty = dialog.querySelector("[data-empty]");
  submit.title = "Add ideas (Ctrl or Command + Enter)";
  submit.setAttribute("aria-keyshortcuts","Control+Enter Meta+Enter");
  function close(added){
    if (dialog.open && typeof dialog.close === "function") dialog.close();
    dialog.remove();
    const focus = !added && opener?.isConnected && opener !== document.body ? opener : board;
    focus.focus();
  }
  function update(){
    const {titles,error} = readMindMapCapture(input.value);
    const fragment = document.createDocumentFragment();
    // The count always reflects the complete batch. Keep even a large paste's
    // preview short enough to scan without a second long scrolling pane.
    for (const title of titles.slice(0,6)){
      const li = document.createElement("li"); li.textContent = title; fragment.append(li);
    }
    children.replaceChildren(fragment);
    empty.textContent = titles.length > 6 ? `+${titles.length-6} more` : "New subtopics will appear here.";
    empty.hidden = !!titles.length && titles.length <= 6;
    status.textContent = error || `${titles.length} ${titles.length === 1 ? "idea" : "ideas"}`;
    status.classList.toggle("ts-invalid",!!error);
    input.setAttribute("aria-invalid",String(!!error));
    submit.disabled = !!error || !titles.length;
  }
  function apply(){
    const {titles,error} = readMindMapCapture(input.value);
    if (error || !titles.length){ update(); return; }
    const dest = state.activePageId === pageId && nodeById(targetId);
    if (!dest || !canAddMindMapTopics(dest) || !addMindMapIdeas(dest,titles).length){
      status.textContent = "The destination topic is no longer available to edit.";
      status.classList.add("ts-invalid");
      return;
    }
    close(true);
  }
  input.addEventListener("input",update);
  submit.addEventListener("click",apply);
  cancel.addEventListener("click",()=>close(false));
  dialog.addEventListener("cancel",ev => { ev.preventDefault(); close(false); });
  dialog.addEventListener("keydown",ev => {
    ev.stopPropagation(); // The ribbon and canvas must never handle dialog shortcuts.
    if (ev.isComposing || ev.keyCode === 229) return;
    if (ev.key === "Escape"){ ev.preventDefault(); close(false); }
    if (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey)){
      ev.preventDefault(); if (!ev.repeat) apply();
    }
    if (ev.key === "Tab"){
      const last = submit.disabled ? cancel : submit;
      if (ev.shiftKey && document.activeElement === input){ ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && document.activeElement === last){ ev.preventDefault(); input.focus(); }
    }
  });
  document.body.append(dialog);
  if (typeof dialog.showModal === "function") dialog.showModal(); else dialog.setAttribute("open","");
  update(); input.focus();
  return true;
}
