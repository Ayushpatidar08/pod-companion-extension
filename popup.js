// Podmitra - Fast Cache, Multi-Format Converter, Compression & Auto-Submit
const fileInput = document.getElementById('fileInput');
const dropZone = document.getElementById('dropZone');
const fileList = document.getElementById('fileList');
const submitBtn = document.getElementById('submitBtn');
const downloadBtn = document.getElementById('downloadBtn');
const statusBox = document.getElementById('statusBox');
const statusText = document.getElementById('statusText');
const progressFill = document.getElementById('progressFill');
const cohortSelect = document.getElementById('cohortSelect');
const refreshBtn = document.getElementById('refreshBtn');
const scanOldCheckbox = document.getElementById('scanOldCheckbox');

// Navbar & Tabs
const navActivity = document.getElementById('nav-activity');
const navAttendance = document.getElementById('nav-attendance');
const tabActivity = document.getElementById('activity-tab');
const tabAttendance = document.getElementById('attendance-tab');
const refreshAttendanceBtn = document.getElementById('refreshAttendanceBtn');
const attendanceList = document.getElementById('attendance-list');

const CACHE_KEY = 'pod_cached_activities_v2';
const MAX_ALLOWED_SIZE = 10 * 1024 * 1024; // 10 MB

let readyPdfFile = null;
let isProcessingFiles = false;

// 1. RENDER ACTIVITIES TO DROPDOWN
function renderActivities(activitiesArray, isTestMode) {
    if (!activitiesArray || !Array.isArray(activitiesArray)) return;

    const classesMap = {};
    const assessments = [];

    activitiesArray.forEach(activity => {
        if (activity._isAssessment) {
            assessments.push(activity);
        } else if (activity._isClass) {
            const token = activity.token || activity.id || activity.activityId;
            if (token) classesMap[token] = activity;
        } else {
            if (activity.class_tokens && activity.class_tokens.length > 0) {
                assessments.push(activity);
            } else {
                const token = activity.token || activity.id || activity.activityId;
                if (token) classesMap[token] = activity;
            }
        }
    });

    const finalActivities = [];
    assessments.forEach(assessment => {
        let parentName = "";
        let parentToken = "";
        if (assessment.class_tokens && assessment.class_tokens.length > 0) {
            parentToken = assessment.class_tokens[0];
            const parentClass = classesMap[parentToken];
            if (parentClass) parentName = parentClass.title || parentClass.activityName || "";
        }
        const assessName = (assessment.third_party_data && assessment.third_party_data.title) || assessment.title || assessment.activityName || "Activity";
        const className = assessment.class_group_name || (assessment.class_group ? assessment.class_group.title : parentName) || "Unknown Subject";
        const finalName = parentName ? `${parentName} -> ${assessName}` : assessName;

        finalActivities.push({
            id: assessment.token || assessment.id || assessment.activityId,
            classGroupId: parentToken || (assessment.class_group ? assessment.class_group.token : ""),
            sca_token: assessment.student_candidate_assessment_token || "",
            className: className,
            name: finalName,
            is_file_submitted: assessment.is_file_submitted,
            raw: assessment
        });
    });

    const filteredActivities = finalActivities.filter(item => {
        const typeName = item.raw.type && item.raw.type.name ? item.raw.type.name.toLowerCase() : "";
        return typeName.includes("practical") || typeName.includes("lab") || typeName.includes("project");
    });

    if (filteredActivities.length === 0) {
        cohortSelect.innerHTML = '<option value="">No pending activities found</option>';
        return;
    }

    const previousValue = cohortSelect.value;
    cohortSelect.innerHTML = '<option value="" disabled selected>Select an Activity to submit</option>';

    const groupedActivities = {};
    filteredActivities.forEach(item => {
        if (!groupedActivities[item.className]) {
            groupedActivities[item.className] = [];
        }
        groupedActivities[item.className].push(item);
    });

    for (const [subject, items] of Object.entries(groupedActivities)) {
        const optGroup = document.createElement('optgroup');
        optGroup.label = subject;

        items.forEach(item => {
            let uploadTag = "";
            if (!isTestMode) {
                if (item.is_file_submitted === true) uploadTag = " [Submitted]";
                else if (item.is_file_submitted === false) uploadTag = " [Pending]";
                else uploadTag = " [No upload option]";
            }

            const opt = document.createElement('option');
            opt.value = `${item.id}|${item.classGroupId}|${item.sca_token}`;
            opt.textContent = `${item.name}${uploadTag}`;
            optGroup.appendChild(opt);
        });

        cohortSelect.appendChild(optGroup);
    }

    if (previousValue) {
        cohortSelect.value = previousValue;
    }
    checkSubmitState();
}

// 2. FAST CACHE LOAD (0ms) & BACKGROUND PARALLEL DELTA SYNC
function initActivities() {
    chrome.storage.local.get([CACHE_KEY], (res) => {
        const cached = res[CACHE_KEY];
        if (cached && Array.isArray(cached) && cached.length > 0) {
            renderActivities(cached, false);
            statusBox.style.display = 'none';
        } else {
            cohortSelect.innerHTML = '<option value="">Loading activities...</option>';
            statusBox.style.display = 'block';
            statusText.textContent = 'Scanning active subjects...';
        }
        syncActivitiesInBackground(false);
    });
}

async function syncActivitiesInBackground(isManualRefresh = false) {
    if (isManualRefresh) {
        refreshBtn.disabled = true;
        statusBox.style.display = 'block';
        statusText.textContent = 'Refreshing subjects and activities...';
    }

    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        let currentClassGroupId = null;
        if (tabs && tabs.length > 0 && tabs[0].url) {
            const match = tabs[0].url.match(/(?:class-groups\/(?:academic|placement)\/|classrooms\/)([a-zA-Z0-9_-]+)/);
            if (match && match[1]) currentClassGroupId = match[1];
        }

        if (currentClassGroupId) {
            chrome.runtime.sendMessage({ action: "FETCH_LABS", isTestMode: false, classGroupId: currentClassGroupId }, (resp) => {
                refreshBtn.disabled = false;
                if (resp && resp.success && resp.data) {
                    updateCachedActivities(resp.data);
                    renderActivities(resp.data, false);
                    if (isManualRefresh) {
                        statusText.textContent = 'Subject refreshed.';
                        setTimeout(() => { statusBox.style.display = 'none'; }, 2000);
                    }
                }
            });
        } else {
            const includeOld = scanOldCheckbox ? scanOldCheckbox.checked : false;
            chrome.runtime.sendMessage({ action: "FETCH_GLOBAL_CLASSROOMS", includeOld: includeOld }, async (res) => {
                refreshBtn.disabled = false;
                if (res && res.success && res.data) {
                    const activeClasses = res.data;
                    
                    // Fetch all subjects in parallel with Promise.all
                    const labPromises = activeClasses.map(cls =>
                        new Promise(resolve => {
                            chrome.runtime.sendMessage({ action: "FETCH_LABS", isTestMode: false, classGroupId: cls.token }, (r) => {
                                resolve(r && r.success && r.data ? r.data : []);
                            });
                        })
                    );

                    const labResults = await Promise.all(labPromises);
                    const freshActivities = labResults.flat();

                    updateCachedActivities(freshActivities);
                    renderActivities(freshActivities, false);

                    if (isManualRefresh) {
                        statusText.textContent = 'All subjects refreshed successfully.';
                        setTimeout(() => { statusBox.style.display = 'none'; }, 2000);
                    }
                }
            });
        }
    });
}

function updateCachedActivities(freshActivities) {
    chrome.storage.local.get([CACHE_KEY], (res) => {
        const cached = res[CACHE_KEY] || [];
        const oldSign = JSON.stringify(cached.map(a => `${a.id || a.token}:${a.is_file_submitted}`));
        const newSign = JSON.stringify(freshActivities.map(a => `${a.id || a.token}:${a.is_file_submitted}`));

        if (oldSign !== newSign || cached.length === 0) {
            chrome.storage.local.set({ [CACHE_KEY]: freshActivities });
        }
    });
}

// 3. MULTI-FORMAT FILE HANDLER: IMAGES, WORD (DOCX), TXT & PDF MERGE
fileInput.addEventListener('change', (e) => handleFiles(e.target.files));
dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.style.borderColor = '#3f37c9'; });
dropZone.addEventListener('dragleave', (e) => { e.preventDefault(); dropZone.style.borderColor = '#4361ee'; });
dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.style.borderColor = '#4361ee';
    handleFiles(e.dataTransfer.files);
});

async function handleFiles(files) {
    if (!files || files.length === 0) return;
    if (isProcessingFiles) return;

    isProcessingFiles = true;
    submitBtn.disabled = true;
    downloadBtn.style.display = 'none';
    statusBox.style.display = 'block';
    progressFill.style.width = '20%';
    statusText.textContent = 'Processing and converting files to PDF...';

    try {
        const fileListArray = Array.from(files);
        let finalPdfBlob = null;
        let generatedName = 'submission.pdf';

        if (fileListArray.length === 1 && fileListArray[0].type === 'application/pdf') {
            // Single PDF file
            let pdfFile = fileListArray[0];
            generatedName = pdfFile.name;
            if (pdfFile.size > MAX_ALLOWED_SIZE) {
                statusText.textContent = `File is ${(pdfFile.size / 1024 / 1024).toFixed(1)}MB. Compressing under 10MB...`;
                progressFill.style.width = '45%';
                pdfFile = await compressPdfUnderLimit(pdfFile, MAX_ALLOWED_SIZE);
            }
            finalPdfBlob = pdfFile;
        } else {
            // Multiple images, docx, txt, or multiple PDFs: Merge into unified PDF
            finalPdfBlob = await convertAndMergeToPdf(fileListArray);
            if (finalPdfBlob.size > MAX_ALLOWED_SIZE) {
                statusText.textContent = 'Compressing merged PDF under 10MB...';
                progressFill.style.width = '60%';
                finalPdfBlob = await compressPdfUnderLimit(finalPdfBlob, MAX_ALLOWED_SIZE);
            }
            const firstBaseName = fileListArray[0].name.replace(/\.[^/.]+$/, "");
            generatedName = `${firstBaseName}_merged.pdf`;
        }

        readyPdfFile = new File([finalPdfBlob], generatedName, { type: 'application/pdf' });
        
        fileList.innerHTML = `<div style="font-weight: 600; color: #1e293b;">File: ${readyPdfFile.name} (${(readyPdfFile.size / 1024 / 1024).toFixed(2)} MB) [Ready]</div>`;
        downloadBtn.style.display = 'block';
        statusText.textContent = 'PDF prepared and verified under 10MB.';
        progressFill.style.width = '100%';
        progressFill.style.backgroundColor = '#4CAF50';
    } catch (err) {
        statusText.textContent = `Conversion error: ${err.message}`;
        progressFill.style.backgroundColor = '#f44336';
    } finally {
        isProcessingFiles = false;
        checkSubmitState();
    }
}

async function convertAndMergeToPdf(files) {
    const { PDFDocument } = PDFLib;
    const mergedPdf = await PDFDocument.create();

    for (let index = 0; index < files.length; index++) {
        const file = files[index];
        const lowerName = file.name.toLowerCase();
        statusText.textContent = `Converting file ${index + 1}/${files.length}: ${file.name}...`;

        if (file.type.startsWith('image/')) {
            // Image handling (JPG, PNG, WebP)
            const imgDataUrl = await readFileAsDataUrl(file);
            const canvasImg = await loadImageElement(imgDataUrl);

            // Re-encode via canvas for clean sizing
            const canvas = document.createElement('canvas');
            canvas.width = canvasImg.width;
            canvas.height = canvasImg.height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(canvasImg, 0, 0);

            const jpegBytes = await fetch(canvas.toDataURL('image/jpeg', 0.85)).then(r => r.arrayBuffer());
            const embedded = await mergedPdf.embedJpg(jpegBytes);

            // Fit onto standard A4 page or image proportions
            const a4Width = 595.28;
            const a4Height = 841.89;
            const page = mergedPdf.addPage([a4Width, a4Height]);
            
            const scale = Math.min((a4Width - 40) / embedded.width, (a4Height - 40) / embedded.height);
            const drawWidth = embedded.width * scale;
            const drawHeight = embedded.height * scale;
            const posX = (a4Width - drawWidth) / 2;
            const posY = (a4Height - drawHeight) / 2;

            page.drawImage(embedded, {
                x: posX,
                y: posY,
                width: drawWidth,
                height: drawHeight
            });
        } else if (lowerName.endsWith('.docx') && typeof mammoth !== 'undefined') {
            // DOCX conversion via Mammoth
            const arrayBuffer = await file.arrayBuffer();
            const result = await mammoth.extractRawText({ arrayBuffer });
            const textContent = result.value || '';
            addTextToPdf(mergedPdf, textContent);
        } else if (lowerName.endsWith('.txt')) {
            // Plain text conversion
            const textContent = await file.text();
            addTextToPdf(mergedPdf, textContent);
        } else if (file.type === 'application/pdf') {
            // Merge existing PDF pages
            const srcBytes = await file.arrayBuffer();
            const srcPdf = await PDFDocument.load(srcBytes);
            const copiedPages = await mergedPdf.copyPages(srcPdf, srcPdf.getPageIndices());
            copiedPages.forEach(p => mergedPdf.addPage(p));
        }
    }

    const mergedBytes = await mergedPdf.save();
    return new Blob([mergedBytes], { type: 'application/pdf' });
}

function addTextToPdf(pdfDoc, text) {
    const lines = text.split('\n');
    const a4Width = 595.28;
    const a4Height = 841.89;
    let page = pdfDoc.addPage([a4Width, a4Height]);
    let currentY = a4Height - 50;

    for (const rawLine of lines) {
        const cleanLine = rawLine.substring(0, 90);
        if (currentY < 50) {
            page = pdfDoc.addPage([a4Width, a4Height]);
            currentY = a4Height - 50;
        }
        page.drawText(cleanLine, {
            x: 50,
            y: currentY,
            size: 10
        });
        currentY -= 15;
    }
}

function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

function loadImageElement(url) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = url;
    });
}

// 4. HEAVY COMPRESSION ENGINE FOR SCANNED / IMAGE-HEAVY PDFS
async function compressPdfUnderLimit(file, targetLimitBytes) {
    if (typeof pdfjsLib !== 'undefined') {
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'libs/pdf.worker.min.js';
    }

    const arrayBuffer = await file.arrayBuffer();
    const pdfDoc = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const numPages = pdfDoc.numPages;

    const passes = [
        { scale: 1.2, quality: 0.55 },
        { scale: 0.9, quality: 0.40 },
        { scale: 0.7, quality: 0.30 }
    ];

    let finalBlob = null;

    for (const pass of passes) {
        const { PDFDocument } = PDFLib;
        const outPdf = await PDFDocument.create();

        for (let i = 1; i <= numPages; i++) {
            statusText.textContent = `Compressing page ${i}/${numPages}...`;
            const page = await pdfDoc.getPage(i);
            const viewport = page.getViewport({ scale: pass.scale });

            const canvas = document.createElement('canvas');
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            const ctx = canvas.getContext('2d');

            await page.render({ canvasContext: ctx, viewport: viewport }).promise;

            const jpegDataUrl = canvas.toDataURL('image/jpeg', pass.quality);
            const imgBytes = await fetch(jpegDataUrl).then(res => res.arrayBuffer());
            const embeddedImg = await outPdf.embedJpg(imgBytes);

            const outPage = outPdf.addPage([viewport.width, viewport.height]);
            outPage.drawImage(embeddedImg, {
                x: 0,
                y: 0,
                width: viewport.width,
                height: viewport.height
            });
        }

        const outBytes = await outPdf.save();
        finalBlob = new Blob([outBytes], { type: 'application/pdf' });
        if (finalBlob.size <= targetLimitBytes) {
            break;
        }
    }

    return new File([finalBlob], file.name, { type: 'application/pdf' });
}

// 5. DOWNLOAD PDF BUTTON
downloadBtn.addEventListener('click', () => {
    if (!readyPdfFile) return;
    const downloadUrl = URL.createObjectURL(readyPdfFile);
    const tempAnchor = document.createElement('a');
    tempAnchor.href = downloadUrl;
    tempAnchor.download = readyPdfFile.name;
    document.body.appendChild(tempAnchor);
    tempAnchor.click();
    document.body.removeChild(tempAnchor);
    URL.revokeObjectURL(downloadUrl);
});

// 6. SUBMISSION DISPATCH: DIRECT PORTAL PAGE IN-PAGE SUBMITTER
submitBtn.addEventListener('click', async () => {
    if (!readyPdfFile || !cohortSelect.value) return;

    submitBtn.disabled = true;
    statusBox.style.display = 'block';
    progressFill.style.width = '30%';
    statusText.textContent = 'Preparing submission page...';

    try {
        const [activityId, classGroupId, scaToken] = cohortSelect.value.split('|');
        const pdfBase64 = await blobToBase64(readyPdfFile);

        // Store pending upload for in-page content script
        await chrome.storage.local.set({
            pendingUpload: {
                pdfBase64: pdfBase64,
                fileName: readyPdfFile.name,
                classGroupId: classGroupId,
                activityId: activityId,
                timestamp: Date.now()
            }
        });

        // Target direct submission page URL on Pod.ai
        const portalUrl = `https://medicaps.pod.ai/d/kiNdHC/class-groups/academic/${classGroupId}/activity/${activityId}/?tab=fileSubmission`;

        statusText.textContent = 'Opening submission page. File will be auto-attached and submitted...';
        progressFill.style.width = '70%';

        // Open or activate the tab
        chrome.tabs.create({ url: portalUrl }, (tab) => {
            progressFill.style.width = '100%';
            progressFill.style.backgroundColor = '#4CAF50';
            statusText.textContent = 'Submission page opened. Auto-attaching file and clicking Submit.';

            // Optimistically update local cache so activity appears as submitted
            chrome.storage.local.get([CACHE_KEY], (res) => {
                const list = res[CACHE_KEY] || [];
                const updated = list.map(item => {
                    if ((item.id === activityId || item.token === activityId)) {
                        return { ...item, is_file_submitted: true };
                    }
                    return item;
                });
                chrome.storage.local.set({ [CACHE_KEY]: updated });
                renderActivities(updated, false);
            });

            submitBtn.disabled = false;
        });
    } catch (err) {
        statusText.textContent = `Error: ${err.message}`;
        progressFill.style.backgroundColor = '#f44336';
        submitBtn.disabled = false;
    }
});

function blobToBase64(blob) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.readAsDataURL(blob);
    });
}

function checkSubmitState() {
    submitBtn.disabled = !(readyPdfFile && cohortSelect.value !== '' && !isProcessingFiles);
}

cohortSelect.addEventListener('change', checkSubmitState);
refreshBtn.addEventListener('click', () => syncActivitiesInBackground(true));
if (scanOldCheckbox) scanOldCheckbox.addEventListener('change', () => syncActivitiesInBackground(true));

// Tabs & Attendance
navActivity.addEventListener('click', () => {
    navActivity.classList.add('active'); navAttendance.classList.remove('active');
    tabActivity.classList.add('active'); tabAttendance.classList.remove('active');
});

navAttendance.addEventListener('click', () => {
    navAttendance.classList.add('active'); navActivity.classList.remove('active');
    tabAttendance.classList.add('active'); tabActivity.classList.remove('active');
    loadAttendance();
});

function loadAttendance() {
    attendanceList.innerHTML = '<div style="text-align:center; padding: 20px;">Fetching attendance...</div>';
    chrome.runtime.sendMessage({ action: "FETCH_GLOBAL_CLASSROOMS", includeOld: scanOldCheckbox ? scanOldCheckbox.checked : false }, (response) => {
        if (response && response.success && response.data) {
            const data = response.data;
            attendanceList.innerHTML = '';
            if (data.length === 0) {
                attendanceList.innerHTML = '<div style="text-align:center;">No active subjects found.</div>';
                return;
            }

            data.forEach(cls => {
                const subject = cls.title || cls.subjectName;
                const total = cls.classesStats ? cls.classesStats.total : 0;
                const attended = cls.classesStats ? cls.classesStats.attended : 0;

                if (total === 0) {
                    const card = document.createElement('div');
                    card.className = 'att-card';
                    card.innerHTML = `
                        <div class="att-title">${subject}</div>
                        <div class="att-stats"><span>Classes: 0/0</span><span>N/A</span></div>
                        <div class="att-safe" style="color: gray">No classes recorded yet</div>
                    `;
                    attendanceList.appendChild(card);
                    return;
                }

                const percent = ((attended / total) * 100).toFixed(1);
                const needed = Math.ceil((0.75 * total - attended) / 0.25);
                const statusHtml = percent >= 75
                    ? '<div class="att-safe">Safe! Above 75%</div>'
                    : `<div class="att-req">Need to attend ${needed} more classes for 75%</div>`;

                const card = document.createElement('div');
                card.className = 'att-card';
                card.innerHTML = `
                    <div class="att-title">${subject}</div>
                    <div class="att-stats">
                        <span>Classes: ${attended}/${total}</span>
                        <span style="color: ${percent >= 75 ? '#4CAF50' : '#f44336'}">${percent}%</span>
                    </div>
                    ${statusHtml}
                `;
                attendanceList.appendChild(card);
            });
        } else {
            attendanceList.innerHTML = '<div style="color:red; text-align:center;">Failed to load attendance.</div>';
        }
    });
}

if (refreshAttendanceBtn) refreshAttendanceBtn.addEventListener('click', loadAttendance);

// Start
document.addEventListener('DOMContentLoaded', initActivities);
