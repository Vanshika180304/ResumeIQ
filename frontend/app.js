const API_BASE_URL = "https://careerfit-black.vercel.app";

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

      const response = await fetch(`${API_BASE_URL}/api/analyze`, {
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

  // ── ATS Resume Checker ───────────────────────────────────────────────────
  const atsForm = document.getElementById('ats-form');
  const atsResumeInput = document.getElementById('ats-resume-input');
  const atsSubmitBtn = document.getElementById('ats-submit-btn');

  const atsDropZone = document.getElementById('ats-drop-zone');
  const atsDropContent = document.getElementById('ats-drop-content');
  const atsFileSelected = document.getElementById('ats-file-selected');
  const atsFileName = document.getElementById('ats-file-name');
  const atsFileSize = document.getElementById('ats-file-size');
  const atsRemoveFileBtn = document.getElementById('ats-remove-file');

  const atsErrorBanner = document.getElementById('ats-error-banner');
  const atsErrorMessage = document.getElementById('ats-error-message');
  const atsDismissErrorBtn = document.getElementById('ats-dismiss-error');

  const atsUploadSection = document.getElementById('ats-upload-section');
  const atsLoadingSection = document.getElementById('ats-loading-section');
  const atsResultsSection = document.getElementById('ats-results-section');
  const atsAnalyzeAgainBtn = document.getElementById('ats-analyze-again-btn');

  function handleATSFile(file) {
    if (!file) return;

    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      showATSError('Please upload a PDF file.');
      atsResumeInput.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showATSError('File is too large. Maximum size is 5 MB.');
      atsResumeInput.value = '';
      return;
    }

    hideATSError();
    atsFileName.textContent = file.name;
    atsFileSize.textContent = formatBytes(file.size);
    atsDropContent.classList.add('hidden');
    atsFileSelected.classList.remove('hidden');
    atsSubmitBtn.disabled = false;
  }

  atsResumeInput.addEventListener('change', (e) => {
    handleATSFile(e.target.files[0]);
  });

  ['dragenter', 'dragover', 'dragleave', 'drop'].forEach((evt) => {
    atsDropZone.addEventListener(evt, preventDefaults, false);
  });

  ['dragenter', 'dragover'].forEach((evt) => {
    atsDropZone.addEventListener(evt, () => atsDropZone.classList.add('drag-over'), false);
  });
  ['dragleave', 'drop'].forEach((evt) => {
    atsDropZone.addEventListener(evt, () => atsDropZone.classList.remove('drag-over'), false);
  });

  atsDropZone.addEventListener('drop', (e) => {
    const dt = e.dataTransfer;
    const files = dt.files;
    if (files.length > 0) {
      atsResumeInput.files = files;
      handleATSFile(files[0]);
    }
  });

  atsRemoveFileBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    atsResumeInput.value = '';
    atsFileSelected.classList.add('hidden');
    atsDropContent.classList.remove('hidden');
    atsSubmitBtn.disabled = true;
  });

  atsSubmitBtn.disabled = true; // init

  function showATSError(msg) {
    atsErrorMessage.textContent = msg;
    atsErrorBanner.classList.remove('hidden');
  }

  function hideATSError() {
    atsErrorBanner.classList.add('hidden');
    atsErrorMessage.textContent = '';
  }

  atsDismissErrorBtn.addEventListener('click', hideATSError);

  atsForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideATSError();

    const file = atsResumeInput.files[0];
    if (!file) return showATSError('Please select a PDF resume.');

    atsUploadSection.classList.add('hidden');
    atsResultsSection.classList.add('hidden');
    atsLoadingSection.classList.remove('hidden');

    const formData = new FormData();
    formData.append('resume', file);

    try {
      const response = await fetch(`${API_BASE_URL}/api/ats`, {
        method: 'POST',
        body: formData,
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Something went wrong on the server.');
      }
      renderATSResults(data);
    } catch (err) {
      atsLoadingSection.classList.add('hidden');
      atsUploadSection.classList.remove('hidden');
      showATSError(err.message || 'Network error. Please try again later.');
    }
  });

  atsAnalyzeAgainBtn.addEventListener('click', () => {
    atsResultsSection.classList.add('hidden');
    atsUploadSection.classList.remove('hidden');
    atsResumeInput.value = '';
    atsFileSelected.classList.add('hidden');
    atsDropContent.classList.remove('hidden');
    atsSubmitBtn.disabled = true;
    window.scrollTo({ top: atsUploadSection.offsetTop, behavior: 'smooth' });
  });

  function renderATSResults(ats) {
    atsLoadingSection.classList.add('hidden');
    atsResultsSection.classList.remove('hidden');
    atsResultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });

    // Score Animation
    const scoreNum = document.getElementById('ats-score-number');
    const ringFill = document.getElementById('ats-score-ring-fill');
    const gradeLabel = document.getElementById('ats-grade-label');
    
    const score = Math.max(0, Math.min(100, ats.atsScore || 0));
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

    const offset = 440 - (440 * score) / 100;
    ringFill.style.strokeDashoffset = '440';
    
    let strokeColor = '#10b981'; // Green default
    if (score >= 90) {
      gradeLabel.textContent = ats.status || 'Excellent ATS Compatibility';
      gradeLabel.style.color = '#34d399';
    } else if (score >= 75) {
      gradeLabel.textContent = ats.status || 'Good ATS Compatibility';
      gradeLabel.style.color = '#34d399';
    } else if (score >= 60) {
      gradeLabel.textContent = ats.status || 'Needs Improvement';
      gradeLabel.style.color = '#fbbf24';
      strokeColor = '#f59e0b';
    } else {
      gradeLabel.textContent = ats.status || 'Poor ATS Compatibility';
      gradeLabel.style.color = '#f87171';
      strokeColor = '#ef4444';
    }
    
    setTimeout(() => {
      ringFill.style.strokeDashoffset = offset;
      ringFill.style.stroke = strokeColor;
    }, 100);

    // Subscores
    const subscoreList = document.getElementById('ats-subscore-list');
    subscoreList.innerHTML = '';
    const catScores = ats.categoryScores || {};
    const subscoreData = [
      { label: 'Structure', value: catScores.structure },
      { label: 'Sections', value: catScores.sections },
      { label: 'Skills', value: catScores.skills },
      { label: 'Experience', value: catScores.experience },
      { label: 'Education', value: catScores.education },
      { label: 'Contact', value: catScores.contact },
      { label: 'Readability', value: catScores.readability },
      { label: 'Formatting', value: catScores.formatting }
    ];

    subscoreData.forEach(item => {
      if (item.value === undefined) return;
      const li = document.createElement('div');
      li.className = 'subscore-item';
      
      let bgColor = '#4f46e5';
      if (item.value >= 80) bgColor = '#10b981';
      else if (item.value >= 60) bgColor = '#f59e0b';
      else bgColor = '#ef4444';

      li.innerHTML = `
        <div class="subscore-label">${item.label}</div>
        <div class="subscore-bar-bg">
          <div class="subscore-bar-fill" style="width: 0%; background: ${bgColor};"></div>
        </div>
        <div class="subscore-value">${item.value}</div>
      `;
      subscoreList.appendChild(li);

      setTimeout(() => {
        li.querySelector('.subscore-bar-fill').style.width = `${item.value}%`;
      }, 300);
    });

    // Sections
    const sectionList = document.getElementById('ats-section-list');
    sectionList.innerHTML = '';
    if (ats.sections) {
      const sectionLabels = {
        summary: 'Professional Summary',
        skills: 'Skills',
        experience: 'Work Experience',
        projects: 'Projects',
        education: 'Education',
        certifications: 'Certifications',
        achievements: 'Achievements'
      };
      for (const [key, isPresent] of Object.entries(ats.sections)) {
        const li = document.createElement('li');
        li.className = 'ats-list-item';
        const icon = isPresent ? '<span class="ats-icon-present">✓</span>' : '<span class="ats-icon-missing">✕</span>';
        li.innerHTML = `${icon} <span>${sectionLabels[key] || key}</span>`;
        sectionList.appendChild(li);
      }
    }

    // Contact
    const contactList = document.getElementById('ats-contact-list');
    contactList.innerHTML = '';
    if (ats.contactInformation) {
      for (const [key, isPresent] of Object.entries(ats.contactInformation)) {
        const li = document.createElement('li');
        li.className = 'ats-list-item';
        const icon = isPresent ? '<span class="ats-icon-present">✓</span>' : '<span class="ats-icon-missing">✕</span>';
        li.innerHTML = `${icon} <span style="text-transform: capitalize;">${key}</span>`;
        contactList.appendChild(li);
      }
    }

    // Issues
    const issueList = document.getElementById('ats-issue-list');
    issueList.innerHTML = '';
    const issues = ats.issues || [];
    if (issues.length === 0) {
      issueList.innerHTML = '<li class="ats-list-item"><span class="ats-icon-present">✓</span> No major formatting issues detected.</li>';
    } else {
      issues.forEach(issue => {
        const li = document.createElement('li');
        li.className = 'ats-list-item';
        const sevIcon = issue.severity === 'high' ? '<span class="ats-icon-high">⚠️</span>' : '<span class="ats-icon-issue">⚠️</span>';
        li.innerHTML = `
          ${sevIcon} 
          <div class="ats-issue-text">
            <span class="ats-issue-desc">${issue.issue}</span>
            <span class="ats-issue-rec">${issue.recommendation}</span>
          </div>
        `;
        issueList.appendChild(li);
      });
    }

    // Suggestions
    const atsSuggestionsList = document.getElementById('ats-suggestion-list');
    atsSuggestionsList.innerHTML = '';
    const atsSuggestions = ats.suggestions || [];
    if (atsSuggestions.length === 0) {
      atsSuggestionsList.innerHTML = '<li class="ats-list-item">Your resume is well optimized for ATS systems!</li>';
    } else {
      atsSuggestions.forEach(sugg => {
        const li = document.createElement('li');
        li.className = 'ats-list-item';
        li.innerHTML = `<span class="ats-icon-issue">💡</span> <span>${sugg}</span>`;
        atsSuggestionsList.appendChild(li);
      });
    }
  }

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
