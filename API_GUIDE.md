# Pod.ai Integration Guide

When you are ready to switch from **Test Mode** (Localhost) to **Real Mode** (Pod.ai), follow these steps to configure the extension.

## Step 1: Find the Exact URLs

1. Open Chrome and go to your Pod.ai portal (e.g., `medicaps.pod.ai/...`).
2. Press **F12** to open Developer Tools and go to the **Network** tab.
3. Refresh the page so it loads your Cohorts/Labs.
4. In the Network tab, look for a request named something like `pending-activities/` or `activities/`. Click on it.
   - **Copy the Request URL** (this goes into `POD_REAL_FETCH_URL` in `background.js`).
5. Now, try uploading a small dummy file to any lab assignment.
6. In the Network tab, look for the upload request (it will be a `POST` request, maybe named `upload/` or an ID).
   - **Copy the Request URL** (this goes into `POD_REAL_UPLOAD_URL` in `background.js`).

## Step 2: Find the Headers

While looking at the Upload request in the Network tab, scroll down to the **Request Headers** section. Look for security tokens that Pod.ai requires. Common ones are:
- `Authorization: Bearer xyz123...`
- `X-CSRF-Token: abc...`

Copy these and paste them into the `POD_HEADERS` object in `background.js`.

*Note: If Pod.ai relies entirely on cookies and doesn't use custom headers, you don't need to add anything to `POD_HEADERS`. Instead, just uncomment the `credentials: 'include'` line in `background.js` so Chrome sends your login cookies automatically.*

## Step 3: Find the File Field Name

Still looking at the Upload request, go to the **Payload** tab (or scroll down to Request Payload). 
Check what they named the file field. Is it called `file`, `document`, `attachment`, or something else?
- If it's not `file`, go to `background.js` line 34: `formData.append('file', blob, 'submission.pdf');` and change the word `'file'` to whatever Pod.ai uses.

## Step 4: Update and Reload

1. Save your changes to `background.js`.
2. Go to `chrome://extensions`.
3. Find your "Pod Auto-Submit" extension and click the **Reload** icon (the circular arrow).
4. Open the extension popup, **turn off "Test Mode"**, and test a real upload!
