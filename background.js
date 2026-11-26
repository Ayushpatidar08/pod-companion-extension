// Configuration placeholders for real Pod.ai API
const POD_HEADERS = {
    "Authorization": "",
    "x-college-id": "kiNdHC",
    "Accept": "application/json, text/plain, */*",
};

// Automatic listener to capture real submit endpoint whenever triggered in browser
let capturedSubmitCall = null;
chrome.webRequest?.onBeforeRequest?.addListener(
    (details) => {
        if (details.method === "POST" || details.method === "PATCH" || details.method === "PUT") {
            if (details.url.includes("assessment") && !details.url.includes("upload-sca-attachment")) {
                let bodyString = "";
                if (details.requestBody?.raw) {
                    try {
                        const decoder = new TextDecoder("utf-8");
                        bodyString = details.requestBody.raw.map(b => decoder.decode(b.bytes)).join("");
                    } catch (_) {}
                }
                capturedSubmitCall = {
                    url: details.url,
                    method: details.method,
                    body: bodyString
                };
                chrome.storage.local.set({ lastCapturedSubmit: capturedSubmitCall });
                console.log("Captured real Pod.ai submit request:", capturedSubmitCall);
            }
        }
    },
    { urls: ["https://api.pod.ai/*"] },
    ["requestBody"]
);

function updateHeaders(callback) {
    chrome.cookies.get({ url: 'https://medicaps.pod.ai', name: 'user_auth_token' }, (cookie1) => {
        if (cookie1 && cookie1.value) {
            POD_HEADERS["Authorization"] = "Token " + cookie1.value;
            callback(true);
        } else {
            chrome.cookies.get({ url: 'https://pod.ai', name: 'global_user_auth_token' }, (cookie2) => {
                if (cookie2 && cookie2.value) {
                    POD_HEADERS["Authorization"] = "Token " + cookie2.value;
                    callback(true);
                } else {
                    callback(false);
                }
            });
        }
    });
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    
    if (request.action === "FETCH_GLOBAL_CLASSROOMS") {
        updateHeaders((success) => {
            if (!success) return sendResponse({ success: false, error: "No auth token found." });
            const statusParam = request.includeOld ? "" : "&status=3";
            fetch(`https://api.pod.ai/v4/api/classrooms/new/?ordering=title&page=1&page_size=100${statusParam}&type=1`, { headers: POD_HEADERS })
            .then(res => res.json())
            .then(data => sendResponse({ success: true, data: data.results || [] }))
            .catch(err => sendResponse({ success: false, error: err.toString() }));
        });
        return true;
    }

    if (request.action === "FETCH_LABS") {
        updateHeaders(() => {
            if (!request.classGroupId) {
                return sendResponse({ success: false, error: "No class group ID provided." });
            }

            const url1 = `https://api.pod.ai/v4/api/classrooms/${request.classGroupId}/participant/classes/index-list/?page=1&page_size=100`;
            const url2 = `https://api.pod.ai/v4/api/classrooms/${request.classGroupId}/participant/assessments/index-list/?page=1&page_size=100`;

            const p1 = fetch(url1, { method: 'GET', headers: POD_HEADERS }).then(r => r.json()).catch(() => ({ results: [] }));
            const p2 = fetch(url2, { method: 'GET', headers: POD_HEADERS }).then(r => r.json()).catch(() => ({ results: [] }));

            Promise.all([p1, p2]).then(results => {
                const data1 = results[0].results || results[0].data || [];
                const data2 = results[1].results || results[1].data || [];
                
                const taggedClasses = data1.map(item => Object.assign({}, item, { _isClass: true }));
                const taggedAssessments = data2.map(item => Object.assign({}, item, { _isAssessment: true }));
                
                sendResponse({ success: true, data: [...taggedClasses, ...taggedAssessments] });
            }).catch(err => {
                console.error("Combined Fetch Error:", err);
                sendResponse({ success: false, error: err.toString() });
            });
        });
        return true;
    }

    if (request.action === "UPLOAD_PDF") {
        updateHeaders(() => {
            fetch(request.pdfBlob)
                .then(res => res.blob())
                .then(async blob => {
                    if (!request.classGroupId) throw new Error("Missing classGroupId. Please refresh the labs list.");

                    // Step 0: PRE-FLIGHT (Always run to get scaToken and attachment_group_uuid)
                    const detailUrl = `https://api.pod.ai/v4/api/classrooms/${request.classGroupId}/participant/assessments/${request.activityId}/`;
                    const detailRes = await fetch(detailUrl, { headers: POD_HEADERS });
                    if (!detailRes.ok) throw new Error("Failed to fetch assignment details.");
                    const detailData = await detailRes.json();
                    
                    const scaToken = detailData.student_candidate_assessment_token;
                    if (!scaToken) throw new Error("Could not find candidate assessment token for this activity.");

                    let attachmentGroupUuid = "";
                    if (detailData.attachments_config && detailData.attachments_config.length > 0) {
                        attachmentGroupUuid = detailData.attachments_config[0].uuid || detailData.attachments_config[0].id || "";
                    }

                    // Step 1: Request Signed URL from Pod.ai
                    const initUrl = `https://api.pod.ai/v4/api/classroom-resources/assessment/${request.activityId}/sca/${scaToken}/upload-sca-attachment/`;
                    const initRes = await fetch(initUrl, {
                        method: 'POST',
                        headers: { ...POD_HEADERS, 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            file_name: request.fileName || 'submission.pdf',
                            file_size: blob.size
                        })
                    });
                    
                    if (!initRes.ok) throw new Error(`HTTP ${initRes.status}. URL tried: ${initUrl}`);
                    
                    const initData = await initRes.json();
                    if (!initData.upload_url) throw new Error("Server didn't return an upload URL.");
                    
                    const attachmentToken = initData.token;

                    // Step 2: Upload Binary directly to Cloud Storage (Cloudflare R2/S3)
                    const s3Res = await fetch(initData.upload_url, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/pdf' },
                        body: blob
                    });

                    if (!s3Res.ok) throw new Error(`Upload to Cloud Storage failed: HTTP ${s3Res.status}`);

                    // Step 3: Final Submit to Pod.ai
                    if (attachmentGroupUuid && attachmentToken) {
                        const payload = JSON.stringify({
                            attachments: [{
                                attachment_group_uuid: attachmentGroupUuid,
                                attachment_tokens: [attachmentToken]
                            }]
                        });

                        const endpointsToTry = [
                            { url: `https://api.pod.ai/v4/api/classroom-resources/assessment/${request.activityId}/sca/${scaToken}/submit-assessment/`, method: 'POST' },
                            { url: `https://api.pod.ai/v4/api/classroom-resources/assessment/${request.activityId}/sca/${scaToken}/submit/`, method: 'POST' },
                            { url: `https://api.pod.ai/v4/api/classroom-resources/assessment/${request.activityId}/sca/${scaToken}/`, method: 'PATCH' },
                            { url: `https://api.pod.ai/v4/api/classroom-resources/assessment/${request.activityId}/sca/${scaToken}/`, method: 'POST' },
                            { url: detailUrl, method: 'PATCH' },
                            { url: detailUrl, method: 'POST' }
                        ];

                        let submitSuccess = false;
                        for (const ep of endpointsToTry) {
                            try {
                                const res = await fetch(ep.url, {
                                    method: ep.method,
                                    headers: { ...POD_HEADERS, 'Content-Type': 'application/json' },
                                    body: payload
                                });
                                if (res.ok) {
                                    submitSuccess = true;
                                    break;
                                }
                            } catch (_) {}
                        }
                    }

                    // Step 4: VERIFICATION - Fetch fresh record directly from Pod.ai
                    const verifyRes = await fetch(detailUrl, { headers: POD_HEADERS });
                    let verifyInfo = null;
                    if (verifyRes.ok) {
                        const freshData = await verifyRes.json();
                        let submittedFileName = request.fileName;
                        let submittedAt = freshData.last_submission_date_time || new Date().toLocaleString();
                        
                        // Extract file name from student_attachments_data if available
                        if (freshData.student_attachments_data) {
                            try {
                                const allGroups = Object.values(freshData.student_attachments_data);
                                for (const fileList of allGroups) {
                                    if (Array.isArray(fileList) && fileList.length > 0) {
                                        submittedFileName = fileList[0].display_name || fileList[0].file_name || submittedFileName;
                                        if (fileList[0].created_at) submittedAt = fileList[0].created_at;
                                        break;
                                    }
                                }
                            } catch (_) {}
                        }

                        verifyInfo = {
                            isFileSubmitted: !!freshData.is_file_submitted,
                            fileName: submittedFileName,
                            submittedAt: submittedAt,
                            statusText: freshData.display_status?.status_display_text || "Submitted"
                        };
                    }

                    if (!verifyInfo || !verifyInfo.isFileSubmitted) {
                        throw new Error("Pod.ai database has not marked this assessment as submitted. Please check the exact submit endpoint.");
                    }

                    // Success with official verification data!
                    sendResponse({ 
                        success: true, 
                        data: { 
                            success: true, 
                            token: attachmentToken, 
                            verifyInfo: verifyInfo,
                            message: "File successfully uploaded and confirmed by Pod.ai!" 
                        }
                    });
                })
                .catch(err => {
                    console.error("Upload Error:", err);
                    sendResponse({ success: false, error: err.toString() });
                });
        });
        return true; 
    }
});
