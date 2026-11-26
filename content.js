// Podmitra In-Page Auto-Submitter Content Script
(function () {
    let isProcessing = false;

    function showStatusBadge(message, bgColor = '#1e293b') {
        let badge = document.getElementById('podmitra-floating-badge');
        if (!badge) {
            badge = document.createElement('div');
            badge.id = 'podmitra-floating-badge';
            badge.style.position = 'fixed';
            badge.style.top = '15px';
            badge.style.right = '15px';
            badge.style.zIndex = '9999999';
            badge.style.padding = '12px 18px';
            badge.style.borderRadius = '8px';
            badge.style.color = '#ffffff';
            badge.style.fontSize = '13px';
            badge.style.fontWeight = '600';
            badge.style.boxShadow = '0 6px 16px rgba(0,0,0,0.2)';
            badge.style.fontFamily = 'system-ui, -apple-system, sans-serif';
            badge.style.transition = 'all 0.3s ease';
            document.body.appendChild(badge);
        }
        badge.style.backgroundColor = bgColor;
        badge.textContent = message;
    }

    function removeStatusBadge(delayMs = 4000) {
        setTimeout(() => {
            const badge = document.getElementById('podmitra-floating-badge');
            if (badge) badge.remove();
        }, delayMs);
    }

    // Helper: Find and click the "Submission" tab if not already active
    async function ensureSubmissionTabActive() {
        // Look for tab elements (MUI tabs, tab buttons, role=tab)
        const candidates = Array.from(document.querySelectorAll('[role="tab"], .MuiTab-root, button, a, div[role="tab"]'));
        
        const submissionTab = candidates.find(el => {
            const text = (el.textContent || '').trim().toLowerCase();
            return text.includes('submission') || text === 'submissions' || text.includes('file submission');
        });

        if (submissionTab) {
            const isSelected = submissionTab.getAttribute('aria-selected') === 'true' ||
                submissionTab.classList.contains('Mui-selected') ||
                submissionTab.classList.contains('active');

            if (!isSelected) {
                showStatusBadge('Podmitra: Switching to Submission tab...', '#2563eb');
                submissionTab.scrollIntoView({ behavior: 'smooth', block: 'center' });
                submissionTab.click();
                submissionTab.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
                submissionTab.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
                // Wait for React to render the submission panel DOM
                await new Promise(r => setTimeout(r, 800));
                return true;
            }
            return true;
        }
        return false;
    }

    // Helper: Check if an "Upload / Add File" button needs to be clicked to open modal
    async function openUploadModalIfRequired() {
        // Check if file input already exists
        if (document.querySelector('input[type="file"]')) {
            return true;
        }

        // Look for buttons that open the file upload modal
        const buttons = Array.from(document.querySelectorAll('button, div[role="button"], label'));
        const uploadTrigger = buttons.find(b => {
            const text = (b.textContent || '').trim().toLowerCase();
            const id = (b.id || '').toLowerCase();
            return id.includes('upload') ||
                id.includes('submitfiles') ||
                text.includes('upload file') ||
                text.includes('add file') ||
                text === 'upload' ||
                text.includes('submit assignment');
        });

        if (uploadTrigger) {
            uploadTrigger.click();
            await new Promise(r => setTimeout(r, 600));
            return true;
        }
        return false;
    }

    async function checkPendingUpload() {
        if (isProcessing) return;

        chrome.storage.local.get(['pendingUpload'], async (res) => {
            const pending = res.pendingUpload;
            if (!pending || !pending.pdfBase64) return;

            // Check if user is on an activity page or if target matches
            const currentUrl = window.location.href;
            const isActivityPage = currentUrl.includes('/activity/') || 
                (pending.activityId && currentUrl.includes(pending.activityId)) ||
                currentUrl.includes('class-groups');

            if (!isActivityPage) return;

            isProcessing = true;
            showStatusBadge('Podmitra: Locating Submission section...', '#2563eb');

            try {
                // Step 1: Ensure the "Submission" tab is clicked and active
                let tabFound = false;
                for (let attempt = 0; attempt < 15; attempt++) {
                    tabFound = await ensureSubmissionTabActive();
                    if (tabFound) break;
                    await new Promise(r => setTimeout(r, 400));
                }

                // Step 2: Open upload modal/form if required
                await openUploadModalIfRequired();

                // Step 3: Wait for file input to appear in DOM
                let fileInput = null;
                for (let attempt = 0; attempt < 25; attempt++) {
                    fileInput = document.querySelector('input[type="file"]');
                    if (fileInput) break;

                    // Retry clicking submission tab or upload button in case DOM was slow
                    await ensureSubmissionTabActive();
                    await openUploadModalIfRequired();
                    await new Promise(r => setTimeout(r, 400));
                }

                if (!fileInput) {
                    showStatusBadge('Podmitra: File upload form not found. Please click Submission manually.', '#dc2626');
                    isProcessing = false;
                    return;
                }

                // Step 4: Prepare File and Attach via DataTransfer
                showStatusBadge('Podmitra: Attaching ' + (pending.fileName || 'file') + '...', '#2563eb');
                const blob = await fetch(pending.pdfBase64).then(r => r.blob());
                const file = new File([blob], pending.fileName || 'submission.pdf', { type: 'application/pdf' });

                const dataTransfer = new DataTransfer();
                dataTransfer.items.add(file);
                fileInput.files = dataTransfer.files;

                // Dispatch events to notify React/MUI form
                fileInput.dispatchEvent(new Event('change', { bubbles: true }));
                fileInput.dispatchEvent(new Event('input', { bubbles: true }));

                // Clean storage immediately to prevent quota bloat
                chrome.storage.local.remove(['pendingUpload']);

                showStatusBadge('Podmitra: Uploading to Cloudflare, waiting for 100%...', '#0891b2');

                // Step 5: Wait for file upload to complete and Submit button to become active
                let submitBtn = null;
                for (let attempt = 0; attempt < 80; attempt++) {
                    submitBtn = document.getElementById('ActivitySubmitFilesModal--save') ||
                        Array.from(document.querySelectorAll('button')).find(b => {
                            const text = (b.textContent || '').trim().toLowerCase();
                            return text === 'submit' || text === 'save' || text === 'submit assignment';
                        });

                    if (submitBtn) {
                        const isDisabled = submitBtn.disabled ||
                            submitBtn.classList.contains('Mui-disabled') ||
                            submitBtn.getAttribute('aria-disabled') === 'true';

                        if (!isDisabled) {
                            break;
                        }
                    }
                    await new Promise(r => setTimeout(r, 500));
                }

                // Step 6: Click Submit
                if (submitBtn && !submitBtn.disabled && !submitBtn.classList.contains('Mui-disabled')) {
                    showStatusBadge('Podmitra: Clicking Submit button...', '#16a34a');
                    await new Promise(r => setTimeout(r, 500));
                    submitBtn.click();

                    showStatusBadge('Podmitra: Successfully Submitted on Pod.ai!', '#16a34a');
                    chrome.storage.local.remove(['pendingUpload']);
                    removeStatusBadge(5000);
                } else {
                    showStatusBadge('Podmitra: File attached. Click Submit button when ready.', '#d97706');
                    chrome.storage.local.remove(['pendingUpload']);
                    removeStatusBadge(6000);
                }
            } catch (err) {
                showStatusBadge('Podmitra Error: ' + err.message, '#dc2626');
                removeStatusBadge(6000);
            }

            isProcessing = false;
        });
    }

    // Run automatically on load and monitor navigation
    checkPendingUpload();
    setInterval(checkPendingUpload, 1500);
})();
