const APP_VERSION = '1.0.6-B';
document.querySelector('#appVersion').textContent = `v${APP_VERSION}`;

const terminalForm = document.querySelector('#terminalForm');
const terminalInput = document.querySelector('#terminalInput');
const terminalOutput = document.querySelector('#terminalOutput');
const selectFolderButton = document.querySelector('#openBundleButton');
const bundleInput = document.querySelector('#bundleInput');
const dropZone = document.querySelector('#dropZone');
const downloadLogButton = document.querySelector('#downloadLogButton');
const results = document.querySelector('#results');
const errorResults = document.querySelector('#errorResults');
const searchInput = document.querySelector('#searchInput');
const searchRegex = document.querySelector('#searchRegex');
const searchButton = document.querySelector('#searchButton');
const searchResults = document.querySelector('#searchResults');
const searchStatus = document.querySelector('#searchStatus');
const errorStatus = document.querySelector('#errorStatus');
const scanStatus = document.querySelector('#scanStatus');
const footerStatus = document.querySelector('#footerStatus');
const repairButton = document.querySelector('#repairButton');
const issueCount = document.querySelector('#issueCount');
const fileCount = document.querySelector('#fileCount');
const versionCount = document.querySelector('#versionCount');
const versionModal = document.querySelector('#versionModal');
const releaseSelect = document.querySelector('#releaseSelect');
const manualRelease = document.querySelector('#manualRelease');
const releaseHistory = document.querySelector('#releaseHistory');
const toolDescription = document.querySelector('#toolDescription');
const troubleshootTip = document.querySelector('#troubleshootTip');
const historyButton = document.querySelector('#historyButton');
const historyCount = document.querySelector('#historyCount');
const historyModal = document.querySelector('#historyModal');
const historyList = document.querySelector('#historyList');
const viewerModal = document.querySelector('#viewerModal');
const viewerTitle = document.querySelector('#viewerTitle');
const viewerPath = document.querySelector('#viewerPath');
const viewerCode = document.querySelector('#viewerCode');
const viewerEdit = document.querySelector('#viewerEdit');
const viewerMode = document.querySelector('#viewerMode');
const viewerExport = document.querySelector('#viewerExport');
const exportHistory = document.querySelector('#exportHistory');
const changesModal = document.querySelector('#changesModal');
const changesList = document.querySelector('#changesList');
const diffModal = document.querySelector('#diffModal');
const diffTitle = document.querySelector('#diffTitle');
const diffPath = document.querySelector('#diffPath');
const diffBefore = document.querySelector('#diffBefore');
const diffAfter = document.querySelector('#diffAfter');
const secondWindowToggle = document.querySelector('#secondWindowToggle');
const workspace = document.querySelector('.workspace');
const sidebarToggle = document.querySelector('#sidebarToggle');
const terminalToggle = document.querySelector('#terminalToggle');
const expectedBundles = ['toliman_bundle', 'orin1_bundle', 'asrock_bundle'];
const wikiLinks = {
  drive: '',
  task: '',
  init: '',
  memory: '',
  backtrace: '',
  kernel: '',
  platform: '',
  release: ''
};
let launchFiles = [];
let selectedRelease = '';
let selectedDirectory;
let zipEntries = [];
let errorFindings = [];
let scanMode = 'all';
let loadedEntries = [];
let viewerEntry;
let viewerLineNumber = 1;
let activeChange;
let scanHistory = JSON.parse(localStorage.getItem('launchProtoScanHistory') || '[]');
let changeHistory = JSON.parse(localStorage.getItem('launchProtoChangeHistory') || '[]');
const toolInfo = {
  all: { title: 'Launch Proto Errors', description: 'Compare release names and run every log review check across the selected bundles.', tip: 'Review release mismatches, drive availability, task crashes, initialization failures, memory exhaustion, platform mismatches, backtraces, and kernel faults.' },
  release: { title: 'Image Mismatch', description: 'Compare active_image and staged_image release names across every node.', tip: 'After a successful deploy, active_image should match across nodes. A staged_image with FAILED state is also a deployment signal.' },
  drive: { title: 'Drive Presence', description: 'Find logs showing that an NVMe drive is missing or a drive check failed.', tip: 'Inspect /dev/nvme messages in boot_0 syslogs. A missing drive may require a ping check or hardware investigation.' },
  task: { title: 'Task Crashes', description: 'Find task crash markers, process monitor failures, and crash-related messages.', tip: 'Inspect the affected task near the crash timestamp, then review associated tasks and syslog entries.' },
  init: { title: 'Task Initialization', description: 'Find orchestrator timeouts and tasks that did not report ready.', tip: 'Start with orchestrator files. A timeout means a task failed its startup or dependency checks.' },
  platform: { title: 'Platform / MABX', description: 'Compare real and reference robotics platform values and MABX versions.', tip: 'A mismatch between real/reference robotics platform or MABX build IDs can fault deployment validation.' },
  memory: { title: 'Mempool / Memory', description: 'Find mempool exhaustion, chunk allocation, and memory manager failures.', tip: 'Record the first timestamp for each task. Errors beginning seconds before a crash are more likely relevant.' },
  backtrace: { title: 'Backtraces', description: 'Find backtraces and CUDA/DLA errors that commonly accompany task crashes.', tip: 'Open the affected task and inspect the last normal messages before the backtrace, plus related syslog errors.' },
  kernel: { title: 'Kernel / NVMe', description: 'Find kernel faults, NVDLA timeouts, failed submissions, and missing NVMe devices.', tip: 'Prioritize kernel: messages in each node’s boot_0 syslog near the first relevant task error.' }
};
const errorPatterns = [
  { label: 'Drive check failed', mode: 'drive', pattern: /drive\s+check\s+failed|logger\s+drive[^\n]*failed|\/dev\/nvme\w*[^\n]*(?:does\s+not\s+exist|not\s+found|missing)/i },
  { label: 'Task crash', mode: 'task', pattern: /\b(?:task[_ ]crash|crashed!|process_monitor[^\n]*(?:crash|failed))\b/i, ignore: (line) => /(?:config(?:uration)?\s+(?:loaded|loading)|(?:loaded|loading)[^\n]*task[_ ]crash|start(?:ed|ing)[^\n]*task[_ ]crash)/i.test(line) },
  { label: 'Task initialization timeout', mode: 'init', pattern: /timed out\. it did not report ready|failed to wait for task initialization/i },
  { label: 'Mempool / memory exhaustion', mode: 'memory', pattern: /mempool[^\n]*(no more space|running out)|unable to acquire a chunk|memorymanager/i },
  { label: 'Backtrace', mode: 'backtrace', pattern: /backtrace/i },
  { label: 'Kernel / NVDLA fault', mode: 'kernel', pattern: /kernel:[^\n]*(?:nvdla|engine)[^\n]*\b(?:timeout|timed out|error|fault|failed|failure|unable)\b|kernel:[^\n]*\b(?:timeout|timed out|error|fault|failed|failure|unable)\b[^\n]*(?:nvdla|engine)/i },
  { label: 'Robotics platform mismatch', mode: 'platform', pattern: /real robotics platform[^\n]*reference robotics platform|reference robotics platform[^\n]*real robotics platform/i },
  { label: 'MABX version mismatch', mode: 'platform', pattern: /mabx build id[^\n]*mabx version in robotics platform|mabx version in robotics platform[^\n]*mabx build id/i },
  { label: 'Staged image failed', mode: 'release', pattern: /staged_image_state\s*:\s*FAILED/i },
  { label: 'Failure marker', mode: 'task', pattern: /\bFAILED\b/i, ignore: (line) => /(?:config(?:uration)?\s+(?:loaded|loading)|(?:loaded|loading)|starting\s+(?:task|process)|initializ(?:e|ing|ation)\s+(?:started|starting))/i.test(line) }
];

function saveScanHistory(source, files, findingCount, backups) {
  scanHistory.push({ id: crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`, source, files, findingCount, findings: errorFindings.map(({ type, mode, bundle, path, line }) => ({ type, mode, bundle, path, line })), backups: backups.map((entry) => ({ path: entry.path, text: entry.text })), timestamp: new Date().toISOString() });
  localStorage.setItem('launchProtoScanHistory', JSON.stringify(scanHistory));
  historyCount.textContent = scanHistory.length;
}

function recordChange(action, path, summary, before = '', after = '') {
  changeHistory.push({ scanId: scanHistory.at(-1)?.id || '', action, path, summary, before, after, timestamp: new Date().toISOString() });
  localStorage.setItem('launchProtoChangeHistory', JSON.stringify(changeHistory));
}

historyCount.textContent = scanHistory.length;

const commandsButton = document.querySelector('#commandsButton');
const commandsMenu = document.querySelector('#commandsMenu');

function setPanelState(panel, collapsed) {
  workspace.classList.toggle(`${panel}-collapsed`, collapsed);
  const button = panel === 'sidebar' ? sidebarToggle : terminalToggle;
  button.setAttribute('aria-expanded', String(!collapsed));
  button.setAttribute('aria-label', `${collapsed ? 'Open' : 'Collapse'} ${panel === 'sidebar' ? 'tools sidebar' : 'terminal panel'}`);
  button.firstChild.textContent = panel === 'sidebar' ? (collapsed ? '›' : '‹') : (collapsed ? '‹' : '›');
}

[['sidebar', sidebarToggle], ['terminal', terminalToggle]].forEach(([panel, button]) => {
  const collapsed = localStorage.getItem(`launchProto${panel}Collapsed`) === 'true';
  setPanelState(panel, collapsed);
  button.addEventListener('click', () => {
    const next = !workspace.classList.contains(`${panel}-collapsed`);
    setPanelState(panel, next);
    localStorage.setItem(`launchProto${panel}Collapsed`, String(next));
  });
});

commandsButton.addEventListener('click', () => {
  commandsMenu.hidden = !commandsMenu.hidden;
});

document.querySelectorAll('.command-option').forEach((option) => option.addEventListener('click', () => {
  terminalInput.value = option.dataset.command;
  commandsMenu.hidden = true;
  terminalInput.focus();
}));

document.querySelectorAll('.scan-nav').forEach((button) => button.addEventListener('click', () => {
  scanMode = button.dataset.scanMode;
  document.querySelectorAll('.scan-nav').forEach((item) => item.classList.toggle('active', item === button));
  document.querySelector('.checker-toolbar h1').textContent = toolInfo[scanMode].title;
  toolDescription.textContent = toolInfo[scanMode].description;
  troubleshootTip.textContent = toolInfo[scanMode].tip;
  if (launchFiles.length) renderResults();
}));

function addOutput(content, className = 'output-line') {
  const line = document.createElement('div');
  line.className = className;
  line.textContent = content;
  terminalOutput.append(line);
  terminalOutput.scrollTop = terminalOutput.scrollHeight;
}

terminalForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const command = terminalInput.value.trim();
  if (!command) return;
  addOutput(`kfugedi@MacBook-Air ~/lat-ai-error % ${command}`, 'output-line prompt');
  if (command === 'clear') {
    terminalOutput.innerHTML = '';
  } else if (command === 'RefreshApp') {
    addOutput('Clearing loaded folders, scan results, and saved history...', 'output-line muted');
    localStorage.clear();
    sessionStorage.clear();
    setTimeout(() => window.location.reload(), 250);
  } else if (command === 'help') {
    addOutput('Available commands: RefreshApp, check, repair, help, clear, git status', 'output-line muted');
  } else if (command === 'git status') {
    addOutput('On branch main\nWorking tree clean', 'output-line muted');
  } else if (command === 'check') {
    selectFolderButton.click();
  } else {
    addOutput(`zsh: command not found: ${command.split(' ')[0]}`, 'output-line muted');
  }
  terminalInput.value = '';
});

selectFolderButton.addEventListener('click', () => bundleInput.click());
bundleInput.addEventListener('change', () => {
  const files = [...bundleInput.files];
  if (files.length === 1 && files[0].name.toLowerCase().endsWith('.zip')) scanZip(files[0]);
  else if (files.length) scanFiles(files);
});
['dragenter', 'dragover'].forEach((eventName) => dropZone.addEventListener(eventName, (event) => { event.preventDefault(); dropZone.classList.add('dragging'); }));
['dragleave', 'drop'].forEach((eventName) => dropZone.addEventListener(eventName, (event) => { event.preventDefault(); dropZone.classList.remove('dragging'); }));
dropZone.addEventListener('drop', (event) => {
  const files = [...event.dataTransfer.files];
  const zip = files.find((candidate) => candidate.name.toLowerCase().endsWith('.zip'));
  if (zip) scanZip(zip);
  else if (files.length) scanFiles(files);
});

async function scanDirectory(root) {
  const loaded = [];
  const allFiles = [];
  for (const bundle of expectedBundles) {
    try {
      const bundleHandle = await root.getDirectoryHandle(bundle);
      await collectDirectoryFiles(bundleHandle, bundle, allFiles);
    } catch (error) {
      // A missing bundle is reported in the scan summary rather than stopping the other files.
    }
  }
  allFiles.forEach((entry) => { if (getBundleFromPath(entry.path)) loaded.push(entry); });
  scanErrorEntries(allFiles);
  renderBundleInventory(allFiles);
  if (!loaded.length) {
    showEmpty('No expected launch.textproto files found', 'Select the folder containing toliman_bundle, orin1_bundle, and asrock_bundle.');
    return;
  }
  launchFiles = loaded.map((entry) => ({ ...entry, bundle: getBundleFromPath(entry.path), release: getReleaseName(entry.text) }));
  renderResults();
  saveScanHistory(root.name || 'Selected folder', allFiles.map((entry) => entry.path), errorFindings.length, launchFiles);
}

async function collectDirectoryFiles(directory, prefix, output) {
  for await (const entry of directory.values()) {
    if (entry.kind === 'directory') await collectDirectoryFiles(entry, `${prefix}/${entry.name}`, output);
    else {
      const file = await entry.getFile();
      output.push({ file, path: `${prefix}/${entry.name}`, text: await file.text(), handle: entry });
    }
  }
}

function getReleaseName(text) {
  return text.match(/^\s*release_name\s*:\s*"([^"]+)"/m)?.[1] || '';
}

function getImageReleases(text) {
  return [...text.matchAll(/(active_image|staged_image)\s*\{([\s\S]*?)\}/g)].flatMap((match) => {
    const release = match[2].match(/release_name\s*:\s*"([^"]+)"/)?.[1];
    const state = match[2].match(/staged_image_state\s*:\s*(\w+)/)?.[1];
    return release ? [{ kind: match[1], release, state }] : [];
  });
}

function escapeHTML(value) {
  return String(value).replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[character]));
}

function getBundleFromPath(path) {
  const parts = path.replaceAll('\\', '/').split('/').filter(Boolean);
  const fileIndex = parts.findIndex((part) => part.toLowerCase() === 'launch.textproto');
  if (fileIndex < 2 || parts[fileIndex - 1].toLowerCase() !== 'configs') return '';
  const bundle = parts[fileIndex - 2];
  return expectedBundles.find((expectedBundle) => expectedBundle.toLowerCase() === bundle.toLowerCase()) || '';
}

function scanFiles(files) {
  zipEntries = [];
  loadedEntries = files.map((file) => ({ path: file.webkitRelativePath || file.name, text: '' }));
  Promise.all(files.map(async (file) => ({ path: file.webkitRelativePath || file.name, text: await file.text() }))).then((entries) => { loadedEntries = entries; renderBundleInventory(entries); scanErrorEntries(entries); });
  const matchingFiles = files.filter((file) => {
    const path = file.webkitRelativePath || file.name;
    return Boolean(getBundleFromPath(path));
  });
  if (!matchingFiles.length) {
    showEmpty('No expected launch.textproto files found', 'Select the folder containing toliman_bundle, orin1_bundle, and asrock_bundle.');
    return;
  }
  Promise.all(matchingFiles.map(async (file) => ({ file, path: file.webkitRelativePath || file.name, text: await file.text() }))).then((loaded) => {
      launchFiles = loaded.map(({ file, path, text }) => ({ file, path, text, bundle: getBundleFromPath(path), release: getReleaseName(text) }));
    renderResults();
    const folderName = (files[0]?.webkitRelativePath || '').split('/')[0] || 'Selected folder';
    saveScanHistory(folderName, files.map((file) => file.webkitRelativePath || file.name), errorFindings.length, launchFiles);
  });
}

async function scanZip(file) {
  try {
    const entries = await readZip(file);
    const allEntries = await expandArchiveEntries(entries);
    loadedEntries = allEntries;
    const matchingEntries = allEntries.filter((entry) => getBundleFromPath(entry.path));
    if (!matchingEntries.length) {
      const sample = entries.slice(0, 10).map((entry) => entry.path).join(', ');
      renderBundleInventory(allEntries);
      scanErrorEntries(allEntries);
      showEmpty('No expected launch.textproto files found', `The archive contains ${entries.length} entries. Found: ${sample}`);
      return;
    }
    zipEntries = entries;
    scanErrorEntries(allEntries);
    renderBundleInventory(allEntries);
    launchFiles = matchingEntries.filter((entry, index, candidates) => candidates.findIndex((candidate) => candidate.path === entry.path) === index).map((entry) => ({ ...entry, file, bundle: getBundleFromPath(entry.path), release: getReleaseName(entry.text) }));
    selectedDirectory = undefined;
    renderResults();
    footerStatus.textContent = `${file.name} loaded`;
    saveScanHistory(`ZIP: ${file.name}`, allEntries.map((entry) => entry.path), errorFindings.length, launchFiles);
  } catch (error) {
    showEmpty('ZIP could not be read', error.message);
  }
}

function runSearch() {
  const query = searchInput.value.trim();
  if (!query) {
    searchStatus.textContent = 'Search loaded files';
    searchResults.innerHTML = '<div class="empty-state compact"><span>Enter a keyword to search</span></div>';
    return;
  }
  let matcher;
  try { matcher = searchRegex.checked ? new RegExp(query, 'i') : new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'); } catch (error) {
    searchStatus.textContent = 'Invalid regular expression';
    searchResults.innerHTML = '<div class="empty-state compact"><span>Fix the regular expression and search again</span></div>';
    return;
  }
  const matches = [];
  loadedEntries.forEach((entry) => entry.text.split(/\r?\n/).forEach((line, index) => { if (matcher.test(line)) matches.push({ ...entry, line, lineNumber: index + 1 }); }));
  searchStatus.textContent = `${matches.length} match${matches.length === 1 ? '' : 'es'}`;
  searchResults.innerHTML = matches.length ? matches.slice(0, 200).map((match) => `<div class="error-row search-match"><span class="error-symbol">⌕</span><div><strong>${escapeHTML(match.path)}</strong><span>line ${match.lineNumber}</span></div><code>${escapeHTML(match.line)}</code></div>`).join('') : '<div class="empty-state compact"><span>No matches found</span></div>';
}

searchButton.addEventListener('click', runSearch);
searchInput.addEventListener('keydown', (event) => { if (event.key === 'Enter') runSearch(); });

function isArchivePath(path) {
  return /\.(?:tar\.gz|gz)$/i.test(path);
}

async function expandArchiveEntries(entries, depth = 0) {
  if (depth > 4) return entries;
  const expanded = [];
  for (const archive of entries) {
    if (!isArchivePath(archive.path)) {
      expanded.push(archive);
      continue;
    }
    const bundle = expectedBundles.find((candidate) => archive.path.toLowerCase().includes(candidate.toLowerCase()));
    if (!bundle) continue;
    const bundleIndex = archive.path.toLowerCase().split('/').findIndex((part) => part === bundle.toLowerCase());
    const gzipPath = archive.path.split('/').slice(bundleIndex + 1).join('/').replace(/\.gz$/i, '');
    const nestedEntries = archive.path.toLowerCase().endsWith('.tar.gz')
      ? await readTarGz(archive.data)
      : [{ path: gzipPath || archive.path.replace(/\.gz$/i, '').split('/').pop(), data: await readGzip(archive.data) }];
    const nested = nestedEntries.map((entry) => ({ ...entry, path: `${bundle}/${entry.path}`, text: entry.text ?? new TextDecoder().decode(entry.data), nestedArchive: archive.path }));
    expanded.push(...await expandArchiveEntries(nested, depth + 1));
  }
  return expanded;
}

function renderResults() {
  const releases = [...new Set(launchFiles.map((entry) => entry.release).filter(Boolean))];
  const hasMismatch = releases.length > 1;
  const visibleFindings = errorFindings.filter((finding) => scanMode === 'all' || finding.mode === scanMode);
  fileCount.textContent = launchFiles.length;
  issueCount.textContent = (hasMismatch ? launchFiles.length - 1 : 0) + visibleFindings.length;
  versionCount.textContent = releases.length;
  scanStatus.textContent = hasMismatch ? `Mismatch found: ${releases.join(' vs ')}` : scanMode === 'all' || scanMode === 'release' ? 'All files match' : `${visibleFindings.length} finding${visibleFindings.length === 1 ? '' : 's'}`;
  scanStatus.className = hasMismatch || visibleFindings.length ? 'scan-warning' : 'scan-good';
  footerStatus.textContent = hasMismatch ? 'Release names need attention' : 'Scan complete';
  repairButton.disabled = scanMode !== 'all' || !launchFiles.length;
  downloadLogButton.disabled = false;
  results.innerHTML = launchFiles.map((entry, index) => `<div class="result-row ${hasMismatch ? 'has-issue' : ''} clickable-row" data-launch-index="${index}"><div class="result-file"><span class="file-icon proto">P</span><div><strong>${escapeHTML(entry.bundle || 'Unknown bundle')}</strong><span>${escapeHTML(entry.path)}</span></div></div><div class="release-value"><span class="release-label">release_name</span><code>${escapeHTML(entry.release || 'Missing')}</code></div><span class="result-state">${entry.release ? (hasMismatch ? 'Mismatch' : 'Matches') : 'Missing value'}</span><button class="view-code" data-launch-index="${index}">View code</button><button class="file-download" data-file-index="${index}">↓ launch.textproto</button></div>`).join('');
  errorStatus.textContent = visibleFindings.length ? `${visibleFindings.length} matches found` : scanMode === 'all' ? 'No Drive or task errors' : `No ${scanMode === 'drive' ? 'Drive check failed' : 'task crash'} errors`;
  errorResults.innerHTML = visibleFindings.length ? visibleFindings.map((finding) => { const wiki = wikiLinks[finding.mode] || ''; return `<div class="error-row clickable-row" data-error-index="${errorFindings.indexOf(finding)}"><span class="error-symbol">!</span><div><strong>${escapeHTML(finding.type)}</strong><span>${escapeHTML(finding.bundle)} · ${escapeHTML(finding.path)}</span></div><code>line ${finding.line}</code><button class="wiki-button" type="button" data-wiki-url="${escapeHTML(wiki)}" ${wiki ? '' : 'disabled'} title="${wiki ? 'Open JIRA wiki' : 'Wiki link pending'}" aria-label="${wiki ? 'Open JIRA wiki' : 'Wiki link pending'}">◈</button><button class="view-code" data-error-index="${errorFindings.indexOf(finding)}">View code</button></div>`; }).join('') : '<div class="empty-state compact"><span class="empty-icon">✓</span><strong>No matching errors found</strong></div>';
  document.querySelectorAll('.file-download').forEach((button) => button.addEventListener('click', () => downloadLaunchFile(launchFiles[Number(button.dataset.fileIndex)])));
  results.querySelectorAll('.view-code').forEach((button) => button.addEventListener('click', (event) => { event.stopPropagation(); const entry = launchFiles[Number(button.dataset.launchIndex)]; openViewer(entry, getReleaseLine(entry.text)); }));
  document.querySelectorAll('[data-launch-index]').forEach((row) => row.addEventListener('click', (event) => { if (!event.target.closest('.file-download')) openViewer(launchFiles[Number(row.dataset.launchIndex)], getReleaseLine(launchFiles[Number(row.dataset.launchIndex)].text)); }));
  document.querySelectorAll('[data-error-index]').forEach((row) => row.addEventListener('click', () => { const finding = errorFindings[Number(row.dataset.errorIndex)]; openViewer({ path: finding.path, text: finding.text }, finding.line); }));
  errorResults.querySelectorAll('.view-code').forEach((button) => button.addEventListener('click', (event) => { event.stopPropagation(); const finding = errorFindings[Number(button.dataset.errorIndex)]; openViewer({ path: finding.path, text: finding.text }, finding.line); }));
  errorResults.querySelectorAll('.wiki-button:not(:disabled)').forEach((button) => button.addEventListener('click', (event) => { event.stopPropagation(); window.open(button.dataset.wikiUrl, '_blank', 'noopener,noreferrer'); }));
}

function getReleaseLine(text) {
  return Math.max(1, text.slice(0, text.search(/release_name\s*:/i)).split(/\r?\n/).length);
}

function openViewer(entry, lineNumber) {
  viewerEntry = entry;
  viewerLineNumber = lineNumber;
  viewerTitle.textContent = entry.path.split('/').pop();
  viewerPath.textContent = entry.path;
  viewerCode.innerHTML = entry.text.split(/\r?\n/).map((line, index) => `<div class="viewer-line ${index + 1 === lineNumber ? 'highlighted' : ''}"><span>${index + 1}</span><code>${escapeHTML(line) || ' '}</code></div>`).join('');
  viewerModal.hidden = false;
  viewerEdit.textContent = 'Edit';
  viewerMode.textContent = 'Read only';
  viewerCode.querySelector('.highlighted')?.scrollIntoView({ block: 'center' });
}

viewerExport.addEventListener('click', () => {
  if (viewerEntry) downloadLaunchFile(viewerEntry);
});

function downloadTextFile(entry, text = entry.text) {
  const blob = new Blob([text], { type: 'text/plain' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = entry.path.split('/').pop() || 'edited-file.txt';
  link.click();
  URL.revokeObjectURL(link.href);
}

viewerEdit.addEventListener('click', async () => {
  if (viewerCode.querySelector('textarea')) {
    const originalText = viewerEntry.text;
    const updatedText = viewerCode.querySelector('textarea').value;
    viewerEntry.text = updatedText;
    const matchingLaunch = launchFiles.find((entry) => entry.path === viewerEntry.path);
    if (matchingLaunch) {
      matchingLaunch.text = updatedText;
      matchingLaunch.release = getReleaseName(updatedText);
      renderResults();
    }
    recordChange('Manual edit', viewerEntry.path, 'Edited file contents in the log viewer', originalText, updatedText);
    try {
      if (viewerEntry.handle) {
        const writable = await viewerEntry.handle.createWritable();
        await writable.write(updatedText);
        await writable.close();
        footerStatus.textContent = 'File changes saved to disk';
      } else if (window.webkit?.messageHandlers?.saveFile) {
        window.webkit.messageHandlers.saveFile.postMessage({ filename: viewerEntry.path.split('/').pop() || 'launch.textproto', text: updatedText });
        footerStatus.textContent = 'Choose where to save the edited file';
      } else {
        downloadTextFile(viewerEntry, updatedText);
        footerStatus.textContent = 'Edited file downloaded';
      }
    } catch (error) {
      downloadTextFile(viewerEntry, updatedText);
      footerStatus.textContent = `Direct save unavailable; edited file downloaded`;
    }
    viewerCode.innerHTML = updatedText.split(/\r?\n/).map((line, index) => `<div class="viewer-line ${index + 1 === viewerLineNumber ? 'highlighted' : ''}"><span>${index + 1}</span><code>${escapeHTML(line) || ' '}</code></div>`).join('');
    viewerEdit.textContent = 'Edit';
    viewerMode.textContent = 'Read only';
    return;
  }
  viewerCode.innerHTML = `<textarea class="viewer-editor" aria-label="Editable log file">${escapeHTML(viewerEntry.text)}</textarea>`;
  viewerEdit.textContent = 'Save changes';
  viewerMode.textContent = 'Editing';
  viewerCode.querySelector('textarea').focus();
});

function scanErrorEntries(entries) {
  errorFindings = [];
  entries.forEach((entry) => {
    const bundle = expectedBundles.find((candidate) => entry.path.toLowerCase().includes(candidate.toLowerCase())) || 'bundle';
    const lines = entry.text.split(/\r?\n/);
    lines.forEach((line, index) => {
      const normalizedLine = line.replace(/[\u001b\u009b]\[[0-?]*[ -/]*[@-~]/g, '').replace(/\s+/g, ' ');
      errorPatterns.forEach((error) => {
      if (error.pattern.test(normalizedLine) && !error.ignore?.(normalizedLine)) errorFindings.push({ type: error.label, mode: error.mode, bundle, path: entry.path, text: entry.text, line: index + 1 });
      });
    });
    const realPlatform = entry.text.match(/real robotics platform(?: is)?\s*[=:\[]?\s*([A-Za-z0-9._-]+)/i)?.[1];
    const referencePlatform = entry.text.match(/reference robotics platform version tag is\s*\[?([A-Za-z0-9._-]+)/i)?.[1];
    if (realPlatform && referencePlatform && realPlatform !== referencePlatform) errorFindings.push({ type: 'Robotics platform mismatch', mode: 'platform', bundle, path: entry.path, text: entry.text, line: lines.findIndex((line) => /reference robotics platform/i.test(line)) + 1 });
    const mabxBuild = entry.text.match(/mabx build id is\s*\[?([A-Za-z0-9._-]+)/i)?.[1];
    const mabxPlatform = entry.text.match(/mabx version in robotics platform is\s*([A-Za-z0-9._-]+)/i)?.[1];
    if (mabxBuild && mabxPlatform && mabxBuild !== mabxPlatform) errorFindings.push({ type: 'MABX version mismatch', mode: 'platform', bundle, path: entry.path, text: entry.text, line: lines.findIndex((line) => /mabx version in robotics platform/i.test(line)) + 1 });
  });
  const seenFindings = new Set();
  errorFindings = errorFindings.filter((finding) => {
    const key = finding.type === 'Failure marker' ? `${finding.type}|${finding.bundle}` : `${finding.type}|${finding.path}`;
    if (seenFindings.has(key)) return false;
    seenFindings.add(key);
    return true;
  });
  if (launchFiles.length) renderResults();
}

function showEmpty(title, description) {
  launchFiles = [];
  errorFindings = [];
  fileCount.textContent = '0'; issueCount.textContent = '-'; versionCount.textContent = '-'; repairButton.disabled = true;
  downloadLogButton.disabled = true;
  scanStatus.textContent = 'Waiting for a folder'; footerStatus.textContent = 'No matching files';
  results.innerHTML = `<div class="empty-state"><span class="empty-icon">!</span><strong>${title}</strong><span>${description}</span></div>`;
}

repairButton.addEventListener('click', () => {
  const releases = [...new Set(launchFiles.map((entry) => entry.release).filter(Boolean))];
  releaseSelect.innerHTML = releases.map((release) => `<option value="${release}">${release}</option>`).join('');
  const saved = JSON.parse(localStorage.getItem('launchProtoReleaseNames') || '[]');
  releaseHistory.innerHTML = saved.map((release) => `<option value="${release}"></option>`).join('');
  manualRelease.value = '';
  versionModal.hidden = false;
  releaseSelect.focus();
});

document.querySelector('#closeModal').addEventListener('click', () => { versionModal.hidden = true; });
document.querySelector('#clearHistory').addEventListener('click', () => {
  localStorage.removeItem('launchProtoReleaseNames');
  releaseHistory.innerHTML = '';
  addOutput('Deleted saved release names', 'output-line muted');
});

historyButton.addEventListener('click', () => {
  historyList.innerHTML = scanHistory.length ? [...scanHistory].reverse().map((scan) => `<div class="history-item"><strong>${escapeHTML(scan.source)}</strong><span>${new Date(scan.timestamp).toLocaleString()} · ${scan.files.length} files · ${scan.findingCount} findings</span><div class="history-file-tools"><select aria-label="Backup file"><option value="">Select backup file</option>${(scan.backups || []).map((backup, index) => `<option value="${index}">${escapeHTML(backup.path)}</option>`).join('')}</select><button class="history-open" data-history-id="${scan.id}">Open file</button><button class="history-changes" data-history-id="${scan.id}">View changes</button></div></div>`).join('') : '<div class="empty-state compact"><span>No scans recorded yet</span></div>';
  document.querySelectorAll('.history-open').forEach((button) => button.addEventListener('click', () => openHistoryBackup(button.dataset.historyId, button.previousElementSibling.value)));
  document.querySelectorAll('.history-changes').forEach((button) => button.addEventListener('click', () => openChanges(button.dataset.historyId)));
  historyModal.hidden = false;
});

function openHistoryBackup(historyId, backupIndex) {
  const scan = scanHistory.find((entry) => entry.id === historyId);
  const backup = scan?.backups?.[Number(backupIndex || 0)];
  if (backup) openViewer(backup, 1);
}

function openChanges(historyId) {
  const changes = changeHistory.filter((change) => change.scanId === historyId || !historyId);
  changesList.innerHTML = changes.length ? changes.map((change) => `<div class="change-item"><div><strong>${escapeHTML(change.action)}</strong><span>${escapeHTML(change.path)} · ${new Date(change.timestamp).toLocaleString()}</span><code>${escapeHTML(change.summary)}</code></div>${change.before !== undefined && change.after !== undefined ? `<button class="compare-change" data-change-index="${changeHistory.indexOf(change)}">Compare</button>` : '<em>Summary only</em>'}</div>`).join('') : '<div class="empty-state compact"><span>No changes recorded for this scan</span></div>';
  changesList.querySelectorAll('.compare-change').forEach((button) => button.addEventListener('click', () => openDiff(changeHistory[Number(button.dataset.changeIndex)])));
  changesModal.hidden = false;
}

function openDiff(change) {
  if (secondWindowToggle.checked) {
    openDiffWindow(change);
    return;
  }
  diffTitle.textContent = change.action;
  diffPath.textContent = change.path;
  diffBefore.textContent = addLineNumbers(change.before || '(file was empty)');
  diffAfter.textContent = addLineNumbers(change.after || '(file is empty)');
  diffModal.hidden = false;
}

function addLineNumbers(text) {
  return text.split(/\r?\n/).map((line, index) => `${String(index + 1).padStart(4, ' ')}  ${line}`).join('\n');
}

function openDiffWindow(change) {
  const popup = window.open('', '_blank', 'width=1200,height=800');
  if (!popup) {
    secondWindowToggle.checked = false;
    openDiff(change);
    return;
  }
  const before = escapeHTML(addLineNumbers(change.before || '(file was empty)')).replaceAll('\n', '<br>');
  const after = escapeHTML(addLineNumbers(change.after || '(file is empty)')).replaceAll('\n', '<br>');
  popup.document.write(`<!doctype html><title>Before and After · ${escapeHTML(change.path)}</title><style>body{margin:0;background:#111718;color:#dce5dd;font:13px ui-monospace,monospace}header{padding:22px 28px;border-bottom:1px solid #34403b}h1{font:700 18px system-ui;margin:5px 0}p{color:#89978e;font-size:11px}.columns{display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:20px 28px}.column{min-width:0}.label{padding:9px 12px;background:#1d2524;border:1px solid #35413d;color:#a8b4aa;font-size:11px}.before .label{color:#e89c80}.after .label{color:#a5dc60}.code{height:calc(100vh - 160px);overflow:auto;padding:16px;background:#151b1b;border:1px solid #35413d;line-height:1.7;white-space:pre-wrap;overflow-wrap:anywhere}.before .code{box-shadow:inset 3px 0 #a95757}.after .code{box-shadow:inset 3px 0 #a5dc60}</style><header><small>LAUNCH PROTO ERRORS · SIDE-BY-SIDE COMPARISON</small><h1>${escapeHTML(change.action)}</h1><p>${escapeHTML(change.path)} · ${new Date(change.timestamp).toLocaleString()}</p></header><main class="columns"><section class="column before"><div class="label">BEFORE</div><div class="code">${before}</div></section><section class="column after"><div class="label">AFTER</div><div class="code">${after}</div></section></main>`);
  popup.document.close();
}
document.querySelector('#closeHistory').addEventListener('click', () => { historyModal.hidden = true; });
document.querySelector('#closeChanges').addEventListener('click', () => { changesModal.hidden = true; });
document.querySelector('#closeDiff').addEventListener('click', () => { diffModal.hidden = true; });
document.querySelector('#closeViewer').addEventListener('click', () => { viewerModal.hidden = true; });
document.querySelector('#clearScanHistory').addEventListener('click', () => {
  scanHistory = [];
  changeHistory = [];
  localStorage.removeItem('launchProtoScanHistory');
  localStorage.removeItem('launchProtoChangeHistory');
  historyCount.textContent = '0';
  historyList.innerHTML = '<div class="empty-state compact"><span>No scans recorded yet</span></div>';
});
exportHistory.addEventListener('click', () => {
  const lines = ['Launch Proto Errors scan documentation', `Exported: ${new Date().toISOString()}`, ''];
  [...scanHistory].reverse().forEach((scan, index) => {
    lines.push(`Scan ${index + 1}`, `Source: ${scan.source}`, `Time: ${new Date(scan.timestamp).toLocaleString()}`, `Files scanned: ${scan.files.length}`, `Findings: ${scan.findingCount}`, 'Files:', ...scan.files.map((file) => `  - ${file}`), '');
  });
  const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
  const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = 'launch-proto-scan-documentation.txt'; link.click(); URL.revokeObjectURL(link.href);
});
document.querySelector('#confirmRepair').addEventListener('click', () => {
  selectedRelease = manualRelease.value.trim() || releaseSelect.value;
  if (!selectedRelease) return;
  const saved = JSON.parse(localStorage.getItem('launchProtoReleaseNames') || '[]').filter((release) => release !== selectedRelease);
  localStorage.setItem('launchProtoReleaseNames', JSON.stringify([selectedRelease, ...saved]));
  const repairedFiles = launchFiles.map((entry) => ({ ...entry, text: entry.text.replace(/(^\s*release_name\s*:\s*")[^"]*("\s*$)/m, `$1${selectedRelease}$2`), release: selectedRelease }));
  launchFiles.forEach((entry, index) => recordChange('Release repair', entry.path, `Set release_name to ${selectedRelease}`, entry.text, repairedFiles[index].text));
  launchFiles = repairedFiles;
  versionModal.hidden = true;
  renderResults();
  addOutput(`Repaired ${launchFiles.length} launch files to ${selectedRelease}`, 'output-line muted');
  persistRepairs();
});

function downloadLaunchFile(entry) {
  const blob = new Blob([entry.text], { type: 'text/plain' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'launch.textproto';
  link.click();
  URL.revokeObjectURL(link.href);
}

downloadLogButton.addEventListener('click', () => downloadZip('release-log.zip', [{ name: 'release-log.txt', data: createReleaseLog() }]));

function createReleaseLog() {
  const lines = ['Launch Proto Errors release log', `Generated: ${new Date().toISOString()}`, ''];
  launchFiles.forEach((entry) => lines.push(`${entry.bundle}: ${entry.release || 'MISSING'}`, `  ${entry.path}`));
  const releases = [...new Set(launchFiles.map((entry) => entry.release).filter(Boolean))];
  lines.push('', `Versions found: ${releases.join(', ') || 'none'}`, `Status: ${releases.length > 1 ? 'MISMATCH' : 'MATCH'}`, '', 'File errors:');
  if (errorFindings.length) errorFindings.forEach((finding) => lines.push(`${finding.type}: ${finding.bundle} / ${finding.path} (line ${finding.line})`));
  else lines.push('None');
  return lines.join('\n');
}

async function persistRepairs() {
  if (selectedDirectory && launchFiles.every((entry) => entry.handle)) {
    await Promise.all(launchFiles.map(async (entry) => {
      const writable = await entry.handle.createWritable();
      await writable.write(entry.text);
      await writable.close();
    }));
    footerStatus.textContent = 'Files repaired and saved to disk';
    return;
  }
  if (zipEntries.length) {
    const changed = new Map(launchFiles.map((entry) => [entry.path, entry.text]));
    downloadZip('repaired-bundle.zip', zipEntries.map((entry) => ({ name: entry.path, data: changed.get(entry.path) ?? entry.data })));
    footerStatus.textContent = 'Files repaired. Downloaded repaired-bundle.zip';
    return;
  }
  footerStatus.textContent = 'Files repaired. Downloads contain the corrected files.';
  downloadRepairedFiles();
}

function downloadZip(name, files) {
  const blob = new Blob([createZip(files)], { type: 'application/zip' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}

function createZip(files) {
  const encoder = new TextEncoder();
  const chunks = [];
  const central = [];
  let offset = 0;
  files.forEach((file) => {
    const name = encoder.encode(file.name);
    const data = typeof file.data === 'string' ? encoder.encode(file.data) : new Uint8Array(file.data);
    const crc = crc32(data);
    const local = new Uint8Array(30 + name.length);
    const view = new DataView(local.buffer);
    view.setUint32(0, 0x04034b50, true); view.setUint16(4, 20, true); view.setUint16(6, 0, true); view.setUint16(8, 0, true); view.setUint32(14, crc, true); view.setUint32(18, data.length, true); view.setUint32(22, data.length, true); view.setUint16(26, name.length, true); local.set(name, 30);
    chunks.push(local, data);
    const directory = new Uint8Array(46 + name.length); const directoryView = new DataView(directory.buffer);
    directoryView.setUint32(0, 0x02014b50, true); directoryView.setUint16(4, 20, true); directoryView.setUint16(6, 20, true); directoryView.setUint16(8, 0, true); directoryView.setUint16(10, 0, true); directoryView.setUint32(16, crc, true); directoryView.setUint32(20, data.length, true); directoryView.setUint32(24, data.length, true); directoryView.setUint16(28, name.length, true); directoryView.setUint32(42, offset, true); directory.set(name, 46); central.push(directory); offset += local.length + data.length;
  });
  const centralSize = central.reduce((total, item) => total + item.length, 0); const end = new Uint8Array(22); const endView = new DataView(end.buffer);
  endView.setUint32(0, 0x06054b50, true); endView.setUint16(8, files.length, true); endView.setUint16(10, files.length, true); endView.setUint32(12, centralSize, true); endView.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, end], { type: 'application/zip' });
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) { crc ^= byte; for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1)); }
  return (crc ^ 0xffffffff) >>> 0;
}

async function readZip(file) {
  try {
    const response = await fetch('http://127.0.0.1:8080/read-zip', { method: 'POST', body: file });
    if (response.ok) {
      const payload = await response.json();
      return payload.entries.map((entry) => {
        const data = new Uint8Array(entry.data);
        return { path: entry.path, data, text: new TextDecoder().decode(data) };
      });
    }
  } catch (error) {}
  const bytes = new Uint8Array(await file.arrayBuffer()); const view = new DataView(bytes.buffer); let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end -= 1;
  if (end < 0) throw new Error('Invalid ZIP: end-of-directory record not found.');
  const count = view.getUint16(end + 10, true); const centralOffset = view.getUint32(end + 16, true); let cursor = centralOffset; const entries = [];
  for (let index = 0; index < count; index += 1) {
    if (view.getUint32(cursor, true) !== 0x02014b50) throw new Error('Invalid ZIP: central directory is corrupt.');
    const method = view.getUint16(cursor + 10, true); const compressedSize = view.getUint32(cursor + 20, true); const nameLength = view.getUint16(cursor + 28, true); const extraLength = view.getUint16(cursor + 30, true); const commentLength = view.getUint16(cursor + 32, true); const localOffset = view.getUint32(cursor + 42, true); const path = new TextDecoder().decode(bytes.slice(cursor + 46, cursor + 46 + nameLength));
    const localNameLength = view.getUint16(localOffset + 26, true); const localExtraLength = view.getUint16(localOffset + 28, true); const data = bytes.slice(localOffset + 30 + localNameLength + localExtraLength, localOffset + 30 + localNameLength + localExtraLength + compressedSize);
    let uncompressed = data; if (method === 8) { const stream = new DecompressionStream('deflate-raw'); uncompressed = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer()); } else if (method !== 0) throw new Error(`ZIP compression method ${method} is not supported.`);
    entries.push({ path, data: uncompressed, text: new TextDecoder().decode(uncompressed) }); cursor += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

async function readTarGz(data) {
  const bytes = await readGzip(data);
  const entries = [];
  for (let offset = 0; offset + 512 <= bytes.length;) {
    const header = bytes.slice(offset, offset + 512);
    if (!header.some(Boolean)) break;
    const path = new TextDecoder().decode(header.slice(0, 100)).replace(/\0.*$/, '');
    const sizeText = new TextDecoder().decode(header.slice(124, 136)).replace(/\0.*$/, '').trim();
    const size = parseInt(sizeText, 8) || 0;
    const content = bytes.slice(offset + 512, offset + 512 + size);
    entries.push({ path, data: content, text: new TextDecoder().decode(content) });
    offset += 512 + Math.ceil(size / 512) * 512;
  }
  return entries;
}

async function readGzip(data) {
  const stream = new DecompressionStream('gzip');
  return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer());
}

function downloadRepairedFiles() {
  launchFiles.forEach((entry) => {
    const blob = new Blob([entry.text], { type: 'text/plain' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'launch.textproto';
    link.click();
    URL.revokeObjectURL(link.href);
  });
}

document.querySelector('.terminal-panel').addEventListener('click', () => terminalInput.focus());

const jiraQuery = document.querySelector('#jiraQuery');
const jiraSearchButton = document.querySelector('#jiraSearchButton');
const jiraStatus = document.querySelector('#jiraStatus');
const jiraResults = document.querySelector('#jiraResults');
const bundleInventory = document.querySelector('#bundleInventory');
let jiraIssues = [];

async function refreshJiraStatus() {
  try {
    const response = await fetch('/jira/status');
    const payload = await response.json();
    jiraStatus.textContent = payload.configured ? `Configured for ${payload.baseUrl || 'Jira'}` : 'Not configured';
    jiraStatus.className = payload.configured ? 'scan-good' : 'scan-warning';
  } catch (error) {
    jiraStatus.textContent = 'Local server required';
    jiraStatus.className = 'scan-warning';
  }
}
refreshJiraStatus();

jiraSearchButton.addEventListener('click', searchJira);
jiraQuery.addEventListener('keydown', (event) => { if (event.key === 'Enter') searchJira(); });

async function searchJira() {
  const jql = jiraQuery.value.trim();
  if (!jql) {
    jiraStatus.textContent = 'Enter a Jira JQL query';
    jiraStatus.className = 'scan-warning';
    return;
  }
  jiraStatus.textContent = 'Searching Jira...';
  try {
    const response = await fetch(`/jira/search?${new URLSearchParams({ jql })}`);
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || 'Jira search failed');
    jiraIssues = payload.issues || [];
    renderJiraMatches();
  } catch (error) {
    jiraStatus.textContent = error.message;
    jiraStatus.className = 'scan-warning';
  }
}

function stripAdf(value) {
  if (!value) return '';
  if (typeof value === 'string') return value;
  const walk = (node) => {
    if (typeof node === 'string') return node;
    if (Array.isArray(node)) return node.map(walk).join(' ');
    return `${node.text || ''} ${walk(node.content || [])}`;
  };
  return walk(value).replace(/\s+/g, ' ').trim();
}

function renderJiraMatches() {
  jiraStatus.textContent = `${jiraIssues.length} Jira issue${jiraIssues.length === 1 ? '' : 's'} found`;
  if (!jiraIssues.length) {
    jiraResults.innerHTML = '<div class="empty-state compact"><span>No Jira issues matched the query</span></div>';
    return;
  }
  jiraResults.innerHTML = jiraIssues.map((issue) => {
    const fields = issue.fields || {};
    const description = stripAdf(fields.description);
    const issueText = [issue.key, fields.summary, description, ...(fields.labels || [])].filter(Boolean).join(' ').toLowerCase();
    const terms = [...issueText.matchAll(/[a-z0-9][a-z0-9._-]{3,}/gi)].map((match) => match[0].toLowerCase());
    const fileMatches = loadedEntries.filter((entry) => {
      if (!entry.text) return false;
      const lowerText = entry.text.toLowerCase();
      return [...new Set(terms)].some((term) => lowerText.includes(term));
    });
    const status = fields.status?.name || 'Unknown';
    return `<div class="jira-item"><strong>${escapeHTML(issue.key)} · ${escapeHTML(fields.summary || 'No summary')}</strong><span>${escapeHTML(status)} · ${escapeHTML(fields.updated || '')} · ${fileMatches.length} file match${fileMatches.length === 1 ? '' : 'es'}</span><code>${escapeHTML(description.slice(0, 180) || 'No description')}</code></div>`;
  }).join('');
}

function renderBundleInventory(entries) {
  inventoryEntries = entries;
  const bundleRows = expectedBundles.map((bundle) => {
    const bundleFiles = entries.filter((entry) => entry.path.toLowerCase().includes(`/${bundle.toLowerCase()}/`) || entry.path.toLowerCase().startsWith(`${bundle.toLowerCase()}/`));
    const nonEmptyFiles = bundleFiles.filter((entry) => String(entry.text || '').trim().length > 0);
    const launchFilesForBundle = bundleFiles.filter((entry) => /(^|\/)(configs\/)?launch\.textproto$/i.test(entry.path));
    const launchMissing = launchFilesForBundle.length === 0;
    const launchEmpty = launchFilesForBundle.length > 0 && launchFilesForBundle.every((entry) => !String(entry.text || '').trim());
    let state = 'Present';
    let detail = `${bundleFiles.length} file${bundleFiles.length === 1 ? '' : 's'}, ${nonEmptyFiles.length} with data`;
    if (!bundleFiles.length) { state = 'Missing bundle'; detail = 'No files found for this bundle'; }
    else if (launchMissing) { state = 'Missing launch file'; detail = `${bundleFiles.length} files found, launch.textproto not found`; }
    else if (launchEmpty) { state = 'No launch data'; detail = 'launch.textproto is empty'; }
    else if (nonEmptyFiles.length === 0) { state = 'No data'; detail = 'All matched files are empty'; }
    const stateClass = state === 'Present' ? 'scan-good' : 'scan-warning';
    return `<div class="inventory-row"><strong>${escapeHTML(bundle)}</strong><span class="${stateClass}">${escapeHTML(state)}</span><code>${escapeHTML(detail)}</code></div>`;
  });
  bundleInventory.innerHTML = `<div class="inventory-heading"><span class="tool-kicker">BUNDLE INVENTORY</span><strong>${entries.length} archive entries checked</strong></div>${bundleRows.join('')}`;
}

const updateSettingsButton = document.querySelector('#updateSettingsButton');
const updateModal = document.querySelector('#updateModal');
const closeUpdateModal = document.querySelector('#closeUpdateModal');
const updateStatus = document.querySelector('#updateStatus');
const updateInstalled = document.querySelector('#updateInstalled');
const checkUpdateButton = document.querySelector('#checkUpdateButton');
const applyUpdateButton = document.querySelector('#applyUpdateButton');
const revertTarget = document.querySelector('#revertTarget');
const revertTargetManual = document.querySelector('#revertTargetManual');
const revertUpdateButton = document.querySelector('#revertUpdateButton');
const changelogContent = document.querySelector('#changelogContent');
const refreshChangelogButton = document.querySelector('#refreshChangelogButton');
const settingsDropdown = document.querySelector('.settings-dropdown');
const settingsMenu = document.querySelector('#settingsMenu');
const dropdownCheckUpdate = document.querySelector('#dropdownCheckUpdate');
const dropdownApplyUpdate = document.querySelector('#dropdownApplyUpdate');
const dropdownRevertTarget = document.querySelector('#dropdownRevertTarget');
const dropdownRevertManual = document.querySelector('#dropdownRevertManual');
const dropdownRevertButton = document.querySelector('#dropdownRevertButton');
const dropdownChangelog = document.querySelector('#dropdownChangelog');
const dropdownUpdateStatus = document.querySelector('#dropdownUpdateStatus');
const dropdownInstalled = document.querySelector('#dropdownInstalled');

function openUpdateModal() {
  updateModal.hidden = false;
  refreshUpdateStatus();
}

closeUpdateModal.addEventListener('click', () => { updateModal.hidden = true; });
checkUpdateButton.addEventListener('click', refreshUpdateStatus);
refreshChangelogButton.addEventListener('click', refreshChangelog);

async function refreshChangelog() {
  try {
    const response = await fetch('/updates/changelog');
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || 'Could not load the changelog');
    changelogContent.textContent = payload.changelog;
  } catch (error) {
    changelogContent.textContent = error.message;
  }
}

async function refreshUpdateStatus() {
  updateStatus.textContent = 'Checking for updates...';
  updateStatus.className = '';
  applyUpdateButton.disabled = true;
  try {
    const response = await fetch('/updates/status');
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || 'Could not check for updates');
    updateInstalled.textContent = `Installed: ${payload.installed}${payload.branch ? ` · ${payload.branch}` : ''}`;
    if (payload.behind > 0) {
      updateStatus.textContent = `${payload.behind} update${payload.behind === 1 ? '' : 's'} available`;
      updateStatus.className = 'scan-warning';
      applyUpdateButton.disabled = false;
    } else if (payload.ahead > 0) {
      updateStatus.textContent = `Local branch is ${payload.ahead} commit${payload.ahead === 1 ? '' : 's'} ahead`;
      updateStatus.className = 'scan-warning';
    } else {
      updateStatus.textContent = 'This is the latest checked version';
      updateStatus.className = 'scan-good';
      applyUpdateButton.disabled = true;
    }
    const choices = [
      ...(payload.versions || []).map((version) => ({ value: version, label: `Tag · ${version}` })),
      ...(payload.commits || []).slice(0, 20).map((commit) => ({ value: commit.full, label: `${commit.short} · ${commit.subject}` })),
    ];
    const unique = [...new Map(choices.map((choice) => [choice.value, choice])).values()];
    revertTarget.innerHTML = '<option value="">Select a version or commit</option>' + unique.map((choice) => `<option value="${escapeHTML(choice.value)}">${escapeHTML(choice.label)}</option>`).join('');
    changelogContent.textContent = payload.changelog || 'No changelog has been added yet.';
  } catch (error) {
    updateStatus.textContent = error.message;
    updateStatus.className = 'scan-warning';
    updateInstalled.textContent = `App version: ${APP_VERSION}`;
  }
}

applyUpdateButton.addEventListener('click', async () => {
  await applyOrRevertUpdate('/updates/apply', {});
});

revertUpdateButton.addEventListener('click', async () => {
  const target = revertTargetManual.value.trim() || revertTarget.value;
  if (!target) {
    updateStatus.textContent = 'Choose a version or enter a commit/tag';
    updateStatus.className = 'scan-warning';
    return;
  }
  if (!window.confirm(`Revert the application to ${target}?`)) return;
  await applyOrRevertUpdate('/updates/revert', { target });
});

async function applyOrRevertUpdate(url, body) {
  updateStatus.textContent = 'Applying update...';
  try {
    const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || 'The update operation failed');
    updateStatus.textContent = `Updated successfully to ${payload.installed}`;
    updateStatus.className = 'scan-good';
    updateInstalled.textContent = `Installed: ${payload.installed}`;
    changelogContent.textContent = payload.changelog || 'No changelog has been added yet.';
    addOutput(payload.subject ? `Update/revert complete: ${payload.subject}` : 'Update/revert complete', 'output-line muted');
    if (payload.stashCreated) addOutput('Local changes were stashed and can be restored with git stash pop', 'output-line muted');
    setTimeout(() => window.location.reload(), 900);
  } catch (error) {
    updateStatus.textContent = error.message;
    updateStatus.className = 'scan-warning';
  }
}

updateSettingsButton.addEventListener('click', (event) => {
  event.stopPropagation();
  const opening = settingsMenu.hidden;
  settingsMenu.hidden = !opening;
  updateSettingsButton.setAttribute('aria-expanded', String(opening));
  if (opening) refreshDropdownUpdateStatus();
});

document.addEventListener('click', (event) => {
  if (!settingsDropdown.contains(event.target)) {
    settingsMenu.hidden = true;
    updateSettingsButton.setAttribute('aria-expanded', 'false');
  }
});

dropdownCheckUpdate.addEventListener('click', refreshDropdownUpdateStatus);
dropdownChangelog.addEventListener('click', () => {
  settingsMenu.hidden = true;
  updateSettingsButton.setAttribute('aria-expanded', 'false');
  openUpdateModal();
  refreshChangelog();
});

dropdownApplyUpdate.addEventListener('click', async () => {
  await applyOrRevertUpdate('/updates/apply', {});
  refreshDropdownUpdateStatus();
});

dropdownRevertButton.addEventListener('click', async () => {
  const target = dropdownRevertManual.value.trim() || dropdownRevertTarget.value;
  if (!target) {
    dropdownUpdateStatus.textContent = 'Choose a version or enter a commit/tag';
    dropdownUpdateStatus.className = 'scan-warning';
    return;
  }
  if (!window.confirm(`Revert the application to ${target}?`)) return;
  await applyOrRevertUpdate('/updates/revert', { target });
  refreshDropdownUpdateStatus();
});

async function refreshDropdownUpdateStatus() {
  dropdownUpdateStatus.textContent = 'Checking for updates...';
  dropdownUpdateStatus.className = '';
  dropdownApplyUpdate.disabled = true;
  try {
    const response = await fetch('/updates/status');
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || 'Could not check for updates');
    dropdownInstalled.textContent = `${payload.installed}${payload.branch ? ` · ${payload.branch}` : ''}`;
    if (payload.behind > 0) {
      dropdownUpdateStatus.textContent = `${payload.behind} update${payload.behind === 1 ? '' : 's'} available`;
      dropdownUpdateStatus.className = 'scan-warning';
      dropdownApplyUpdate.disabled = false;
    } else if (payload.ahead > 0) {
      dropdownUpdateStatus.textContent = `Local branch is ${payload.ahead} commit${payload.ahead === 1 ? '' : 's'} ahead`;
      dropdownUpdateStatus.className = 'scan-warning';
    } else {
      dropdownUpdateStatus.textContent = 'Latest checked version';
      dropdownUpdateStatus.className = 'scan-good';
      dropdownApplyUpdate.disabled = true;
    }
    const choices = [
      ...(payload.versions || []).map((version) => ({ value: version, label: `Tag · ${version}` })),
      ...(payload.commits || []).slice(0, 20).map((commit) => ({ value: commit.full, label: `${commit.short} · ${commit.subject}` })),
    ];
    const unique = [...new Map(choices.map((choice) => [choice.value, choice])).values()];
    dropdownRevertTarget.innerHTML = '<option value="">Select a version or commit</option>' + unique.map((choice) => `<option value="${escapeHTML(choice.value)}">${escapeHTML(choice.label)}</option>`).join('');
  } catch (error) {
    dropdownUpdateStatus.textContent = error.message;
    dropdownUpdateStatus.className = 'scan-warning';
    dropdownInstalled.textContent = APP_VERSION;
  }
}