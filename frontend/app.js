document.addEventListener('DOMContentLoaded', () => {
  // ── Elements ─────────────────────────────────────────────────────────────
  const form = document.getElementById('analyze-form');
  const resumeInput = document.getElementById('resume-input');
  const jobDescription = document.getElementById('job-description');
  const submitBtn = document.getElementById('submit-btn');

  const dropZone = document.getElementById('drop-zone');
  const dropContent = document.getElementById('drop-content');
  const fileSelected = document.getElementById('file-selected');
  const fileNameDisplay = document.getElementById('file-name');
  const fileSizeDisplay = document.getElementById('file-size');
  const removeFileBtn = document.getElementById('remove-file');

  const charCount = document.getElementById('char-count');
  const charStatus = document.getElementById('char-status');

  const errorBanner = document.getElementById('error-banner');
  const errorMessage = document.getElementById('error-message');
  const dismissErrorBtn = document.getElementById('dismiss-error');

  const loadingSection = document.getElementById('loading-section');
  const uploadSection = document.getElementById('upload-section');
  const resultsSection = document.getElementById('results-section');
  const analyzeAgainBtn = document.getElementById('analyze-again-btn');

  // Loading Steps
  const lsExtract = document.getElementById('ls-extract');
  const lsCompare = document.getElementById('ls-compare');
  const lsGenerate = document.getElementById('ls-generate');

  // ── File Drag & Drop + Selection ─────────────────────────────────────────

  function formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  function handleFile(file) {
    if (!file) return;

    if (file.type !== 'application/pdf') {
      showError('Please upload a PDF file.');
      resumeInput.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showError('File is too large. Maximum size is 5 MB.');
      resumeInput.value = '';
      return;
    }

    hideError();
    fileNameDisplay.textContent = file.name;
    fileSizeDisplay.textContent = formatBytes(file.size);
    dropContent.classList.add('hidden');
    fileSelected.classList.remove('hidden');
    checkFormValidity();
  }

  resumeInput.addEventListener('change', (e) => {
    handleFile(e.target.files[0]);
  });

  ['dragenter', 'dragover', 'dragleave', 'drop'].forEach((evt) => {
    dropZone.addEventListener(evt, preventDefaults, false);
  });
  function preventDefaults(e) { e.preventDefault(); e.stopPropagation(); }

  ['dragenter', 'dragover'].forEach((evt) => {
    dropZone.addEventListener(evt, () => dropZone.classList.add('drag-over'), false);
  });
  ['dragleave', 'drop'].forEach((evt) => {
    dropZone.addEventListener(evt, () => dropZone.classList.remove('drag-over'), false);
  });

  dropZone.addEventListener('drop', (e) => {
    const dt = e.dataTransfer;
    const files = dt.files;
    if (files.length > 0) {
      resumeInput.files = files; // Assign to input
      handleFile(files[0]);
    }
  });

  removeFileBtn.addEventListener('click', (e) => {
    e.stopPropagation(); // prevent clicking the dropzone beneath
    resumeInput.value = '';
    fileSelected.classList.add('hidden');
    dropContent.classList.remove('hidden');
    checkFormValidity();
  });

  // ── Job Description Char Count ───────────────────────────────────────────
  jobDescription.addEventListener('input', () => {
    const len = jobDescription.value.trim().length;
    charCount.textContent = len;
    if (len >= 20) {
      charStatus.textContent = '✓';
      charStatus.style.color = 'var(--accent-green)';
    } else {
      charStatus.textContent = `(${20 - len} more needed)`;
      charStatus.style.color = 'var(--text-muted)';
    }
    checkFormValidity();
  });

  function checkFormValidity() {
    const hasFile = resumeInput.files.length > 0;
    const hasText = jobDescription.value.trim().length >= 20;
    submitBtn.disabled = !(hasFile && hasText);
  }
  checkFormValidity(); // init

  // ── Error Handling ───────────────────────────────────────────────────────
  function showError(msg) {
    errorMessage.textContent = msg;
    errorBanner.classList.remove('hidden');
    // Scroll near error smoothly
    const offset = errorBanner.getBoundingClientRect().top + window.scrollY - 100;
    window.scrollTo({ top: offset, behavior: 'smooth' });
  }

  function hideError() {
    errorBanner.classList.add('hidden');
    errorMessage.textContent = '';
  }

  dismissErrorBtn.addEventListener('click', hideError);

  // ── Form Submission ──────────────────────────────────────────────────────
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideError();

    const file = resumeInput.files[0];
    const jobDescText = jobDescription.value.trim();

    if (!file) return showError('Please select a PDF resume.');
    if (jobDescText.length < 20) return showError('Job description is too short (min 20 chars).');

    // Show Loading state
    uploadSection.classList.add('hidden');
    resultsSection.classList.add('hidden');
    loadingSection.classList.remove('hidden');

    // Reset loading steps
    lsExtract.className = 'ls-step active';
    lsCompare.className = 'ls-step';
    lsGenerate.className = 'ls-step';

    const formData = new FormData();
    formData.append('resume', file);
    formData.append('jobDescription', jobDescText);

    try {
      // Fake step progress for UX (real processing happens synchronously on server)
      setTimeout(() => {
        lsExtract.className = 'ls-step done';
        lsCompare.className = 'ls-step active';
      }, 1500);
      
      setTimeout(() => {
        lsCompare.className = 'ls-step done';
        lsGenerate.className = 'ls-step active';
      }, 3500);

      const response = await fetch('/api/analyze', {
        method: 'POST',
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Something went wrong on the server.');
      }

      renderResults(data);

    } catch (err) {
      loadingSection.classList.add('hidden');
      uploadSection.classList.remove('hidden');
      showError(err.message || 'Network error. Please try again later.');
    }
  });

  // ── Render Results ───────────────────────────────────────────────────────
  function renderResults(data) {
    // data: { matchScore, matchedSkills, missingSkills, suggestions }
    
    // Hide loading, show results
    loadingSection.classList.add('hidden');
    resultsSection.classList.remove('hidden');
    resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });

    // Render Score
    const scoreNum = document.getElementById('score-number');
    const ringFill = document.getElementById('score-ring-fill');
    const gradeBadge = document.getElementById('grade-badge');
    const gradeLabel = document.getElementById('grade-label');
    const scoreDesc = document.getElementById('score-description');

    const score = Math.max(0, Math.min(100, data.matchScore || 0));
    
    // Animate score number
    let currScore = 0;
    const duration = 1500;
    const interval = 20;
    const step = (score / duration) * interval;
    
    const counter = setInterval(() => {
      currScore += step;
      if (currScore >= score) {
        currScore = score;
        clearInterval(counter);
      }
      scoreNum.textContent = Math.round(currScore);
    }, interval);

    // Animate SVG Ring
    // Circumference = 2 * pi * 80 ≈ 502
    const offset = 502 - (502 * score) / 100;
    // reset first to re-trigger animation
    ringFill.style.strokeDashoffset = '502';
    setTimeout(() => {
      ringFill.style.strokeDashoffset = offset;
    }, 100);

    // Set Grade
    gradeBadge.className = 'grade-badge';
    if (score >= 80) {
      gradeBadge.classList.add('excellent');
      gradeBadge.textContent = 'Excellent Fit';
      gradeLabel.textContent = 'Highly Competitive';
      scoreDesc.textContent = "Your resume aligns very well with this job. You have most of the core skills required. Focus on tailoring your cover letter and prepping for interviews!";
    } else if (score >= 60) {
      gradeBadge.classList.add('good');
      gradeBadge.textContent = 'Good Fit';
      gradeLabel.textContent = 'Strong Potential';
      scoreDesc.textContent = "You have a solid foundation for this role, though there are a few skill gaps. Highlight your transferable skills and willingness to learn the missing tech.";
    } else if (score >= 40) {
      gradeBadge.classList.add('fair');
      gradeBadge.textContent = 'Fair Fit';
      gradeLabel.textContent = 'Needs Tailoring';
      scoreDesc.textContent = "There are significant gaps between your resume and the job description. Consider taking a short course or building a project using the missing skills before applying.";
    } else {
      gradeBadge.classList.add('poor');
      gradeBadge.textContent = 'Low Match';
      gradeLabel.textContent = 'Major Skill Gaps';
      scoreDesc.textContent = "This role requires a very different skill set than what is currently on your resume. If this is a pivot, ensure your summary highlights transferable skills clearly.";
    }

    // Render Lists
    renderList('matched-skills-list', data.matchedSkills, 'matched');
    document.getElementById('matched-count').textContent = (data.matchedSkills || []).length;

    renderList('missing-skills-list', data.missingSkills, 'missing');
    document.getElementById('missing-count').textContent = (data.missingSkills || []).length;

    // Render Suggestions
    const suggList = document.getElementById('suggestions-list');
    suggList.innerHTML = '';
    const suggestions = data.suggestions || [];
    
    if (suggestions.length === 0) {
      suggList.innerHTML = '<li class="suggestion-item">Your resume looks perfect for this role!</li>';
    } else {
      suggestions.forEach((sugg, i) => {
        const li = document.createElement('li');
        li.className = 'suggestion-item';
        // Add staggered animation delay
        li.style.animationDelay = `${i * 0.1}s`;
        li.innerHTML = `<div class="suggestion-num">${i + 1}</div><div class="suggestion-text">${sugg}</div>`;
        suggList.appendChild(li);
      });
    }
  }

  function renderList(elementId, itemsArray, typeClass) {
    const ul = document.getElementById(elementId);
    ul.innerHTML = '';
    const arr = itemsArray || [];
    
    if (arr.length === 0) {
      ul.innerHTML = `<li style="color:var(--text-muted);font-size:0.9rem;padding:8px 0">None identified</li>`;
      return;
    }

    arr.forEach((item, i) => {
      const li = document.createElement('li');
      li.className = `skill-item ${typeClass}`;
      li.style.animationDelay = `${i * 0.05}s`;
      li.textContent = item;
      ul.appendChild(li);
    });
  }

  // ── Analyze Again ────────────────────────────────────────────────────────
  analyzeAgainBtn.addEventListener('click', () => {
    resultsSection.classList.add('hidden');
    uploadSection.classList.remove('hidden');
    
    // Optional: Keep the job description but clear the file to force re-upload
    resumeInput.value = '';
    fileSelected.classList.add('hidden');
    dropContent.classList.remove('hidden');
    checkFormValidity();
    
    window.scrollTo({ top: uploadSection.offsetTop, behavior: 'smooth' });
  });

});

// ── Define SVG Gradients via JS to keep HTML clean ─────────────────────────
(function injectGradients() {
  const svgNS = "http://www.w3.org/2000/svg";
  
  // Find score SVG
  const scoreSvg = document.querySelector('.score-ring');
  if(scoreSvg) {
    const defs = document.createElementNS(svgNS, 'defs');
    const linearGrad = document.createElementNS(svgNS, 'linearGradient');
    linearGrad.setAttribute('id', 'scoreGradient');
    linearGrad.setAttribute('x1', '0%');
    linearGrad.setAttribute('y1', '0%');
    linearGrad.setAttribute('x2', '100%');
    linearGrad.setAttribute('y2', '100%');
    
    const stop1 = document.createElementNS(svgNS, 'stop');
    stop1.setAttribute('offset', '0%');
    stop1.setAttribute('stop-color', '#7c3aed');
    
    const stop2 = document.createElementNS(svgNS, 'stop');
    stop2.setAttribute('offset', '50%');
    stop2.setAttribute('stop-color', '#4f46e5');
    
    const stop3 = document.createElementNS(svgNS, 'stop');
    stop3.setAttribute('offset', '100%');
    stop3.setAttribute('stop-color', '#06b6d4');
    
    linearGrad.appendChild(stop1);
    linearGrad.appendChild(stop2);
    linearGrad.appendChild(stop3);
    defs.appendChild(linearGrad);
    scoreSvg.appendChild(defs);
  }

  // Find loader SVG
  const loaderSvg = document.querySelector('.loader-svg');
  if(loaderSvg) {
    const defs = document.createElementNS(svgNS, 'defs');
    const linearGrad = document.createElementNS(svgNS, 'linearGradient');
    linearGrad.setAttribute('id', 'grad');
    linearGrad.setAttribute('x1', '0%');
    linearGrad.setAttribute('y1', '0%');
    linearGrad.setAttribute('x2', '100%');
    linearGrad.setAttribute('y2', '100%');
    
    const stop1 = document.createElementNS(svgNS, 'stop');
    stop1.setAttribute('offset', '0%');
    stop1.setAttribute('stop-color', '#7c3aed');
    
    const stop2 = document.createElementNS(svgNS, 'stop');
    stop2.setAttribute('offset', '100%');
    stop2.setAttribute('stop-color', '#06b6d4');
    
    linearGrad.appendChild(stop1);
    linearGrad.appendChild(stop2);
    defs.appendChild(linearGrad);
    loaderSvg.appendChild(defs);
  }
})();
