# GCP Setup Guide for Anonymous Halloween Video Upload System

## Prerequisites
- Google Cloud Platform account with billing enabled
- `gcloud` CLI installed and authenticated
- Project ID ready (replace `YOUR_PROJECT_ID` throughout)

## Environment Variables
Set these variables for easier setup:
```bash
export PROJECT_ID="YOUR_PROJECT_ID"
export REGION="us-central1"
export FE_BUCKET_NAME="halloween-upload-frontend"
export VIDEO_BUCKET_NAME="halloween-videos-storage"
export FUNCTION_NAME="halloween-upload-handler"
export UPLOAD_SECRET_KEY="your-super-secret-halloween-key-2024"
```

---

## Step 1: Create Frontend Bucket (Static Website Hosting)

### Using gcloud CLI:
```bash
# Create the frontend bucket
gsutil mb -p $PROJECT_ID -c STANDARD -l $REGION gs://$FE_BUCKET_NAME/

# Enable uniform bucket-level access (recommended for public hosting)
gsutil uniformbucketlevelaccess set on gs://$FE_BUCKET_NAME/

# Make the bucket publicly readable
gsutil iam ch allUsers:objectViewer gs://$FE_BUCKET_NAME/

# Configure as static website
gsutil web set -m index.html -e index.html gs://$FE_BUCKET_NAME/
```

### Using Google Cloud Console:
1. Navigate to **Cloud Storage** > **Buckets**
2. Click **CREATE BUCKET**
3. Name: `halloween-upload-frontend` (or your chosen name)
4. Location type: **Region**, choose your preferred region
5. Storage class: **Standard**
6. Uncheck "Enforce public access prevention"
7. Access control: **Uniform**
8. Click **CREATE**
9. Go to **Permissions** tab
10. Click **GRANT ACCESS**
11. Add principal: `allUsers`
12. Role: **Storage Object Viewer**
13. Click **SAVE**
14. Go to bucket details, click **EDIT WEBSITE CONFIGURATION**
15. Main page: `index.html`
16. 404 page: `index.html`

---

## Step 2: Create Video Storage Bucket (Private)

### Using gcloud CLI:
```bash
# Create the video storage bucket
gsutil mb -p $PROJECT_ID -c STANDARD -l $REGION gs://$VIDEO_BUCKET_NAME/

# Create CORS configuration file
cat > cors.json << EOF
[
  {
    "origin": ["https://storage.googleapis.com"],
    "method": ["PUT", "OPTIONS"],
    "responseHeader": ["Content-Type", "Access-Control-Allow-Origin"],
    "maxAgeSeconds": 3600
  }
]
EOF

# Apply CORS policy
gsutil cors set cors.json gs://$VIDEO_BUCKET_NAME/
```

**Important:** After deploying the frontend, update the CORS origin:
```bash
# Update cors.json with your actual frontend URL
cat > cors.json << EOF
[
  {
    "origin": ["https://storage.googleapis.com/$FE_BUCKET_NAME"],
    "method": ["PUT", "OPTIONS"],
    "responseHeader": ["Content-Type", "Access-Control-Allow-Origin"],
    "maxAgeSeconds": 3600
  }
]
EOF

# Reapply CORS policy
gsutil cors set cors.json gs://$VIDEO_BUCKET_NAME/
```

### Using Google Cloud Console:
1. Navigate to **Cloud Storage** > **Buckets**
2. Click **CREATE BUCKET**
3. Name: `halloween-videos-storage` (or your chosen name)
4. Location type: **Region**, choose same region as frontend
5. Storage class: **Standard**
6. Access control: **Uniform**
7. Click **CREATE**
8. **DO NOT** make this bucket public
9. Click on bucket name, go to **Permissions** tab
10. Note the default Cloud Functions service account will be added later

To configure CORS via Console:
1. Click on the bucket
2. Go to **Configuration** tab
3. Click **EDIT** under CORS
4. Add JSON configuration (update after frontend deployment):
```json
[
  {
    "origin": ["https://storage.googleapis.com/halloween-upload-frontend"],
    "method": ["PUT", "OPTIONS"],
    "responseHeader": ["Content-Type", "Access-Control-Allow-Origin"],
    "maxAgeSeconds": 3600
  }
]
```

---

## Step 3: Deploy Cloud Function

### Using gcloud CLI:
```bash
# Navigate to the cloud-function directory
cd cloud-function

# Deploy the function
gcloud functions deploy $FUNCTION_NAME \
  --gen2 \
  --runtime=nodejs20 \
  --region=$REGION \
  --source=. \
  --entry-point=generateUploadUrl \
  --trigger-http \
  --allow-unauthenticated \
  --set-env-vars UPLOAD_SECRET_KEY="$UPLOAD_SECRET_KEY",VIDEO_BUCKET_NAME="$VIDEO_BUCKET_NAME"

# Get the function URL
gcloud functions describe $FUNCTION_NAME --region=$REGION --gen2 --format="value(serviceConfig.uri)"
```

### Using Google Cloud Console:
1. Navigate to **Cloud Functions**
2. Click **CREATE FUNCTION**
3. **Basics:**
   - Environment: **2nd gen**
   - Function name: `halloween-upload-handler`
   - Region: Select your region
4. **Trigger:**
   - Trigger type: **HTTPS**
   - Authentication: **Allow unauthenticated invocations**
   - Click **SAVE**
5. Click **NEXT**
6. **Code:**
   - Runtime: **Node.js 20**
   - Entry point: `generateUploadUrl`
   - Source code: **Inline editor**
   - Copy contents from `index.js` and `package.json`
7. **Runtime, build, connections and security settings:**
   - Runtime environment variables:
     - `UPLOAD_SECRET_KEY`: `your-super-secret-halloween-key-2024`
     - `VIDEO_BUCKET_NAME`: `halloween-videos-storage`
8. Click **DEPLOY**
9. After deployment, click on function name
10. Go to **TRIGGER** tab
11. Copy the **Trigger URL** (you'll need this for the frontend)

---

## Step 4: Grant IAM Permissions

The Cloud Function needs permission to create signed URLs for the video bucket.

### Using gcloud CLI:
```bash
# Get the Cloud Function service account email
FUNCTION_SA=$(gcloud functions describe $FUNCTION_NAME \
  --region=$REGION \
  --gen2 \
  --format="value(serviceConfig.serviceAccountEmail)")

# Grant Storage Object Creator role
gcloud storage buckets add-iam-policy-binding gs://$VIDEO_BUCKET_NAME \
  --member="serviceAccount:$FUNCTION_SA" \
  --role="roles/storage.objectCreator"

# Also grant Storage Admin role for signed URL generation
gcloud storage buckets add-iam-policy-binding gs://$VIDEO_BUCKET_NAME \
  --member="serviceAccount:$FUNCTION_SA" \
  --role="roles/storage.admin"
```

### Using Google Cloud Console:
1. Navigate to **Cloud Storage** > **Buckets**
2. Click on `halloween-videos-storage`
3. Go to **Permissions** tab
4. Click **GRANT ACCESS**
5. Find the service account email:
   - Format: `PROJECT_ID@appspot.gserviceaccount.com` (default)
   - Or check Cloud Function details > Service Account
6. Add principal: The service account email
7. Role: **Storage Admin** (needed for signed URL generation)
8. Click **SAVE**

---

## Step 5: Deploy Frontend

### Using gcloud CLI:
```bash
# First, update index.html with your Cloud Function URL
# Edit the file and replace CLOUD_FUNCTION_URL with your actual URL

# Upload to frontend bucket
gsutil cp frontend/index.html gs://$FE_BUCKET_NAME/

# Set cache control (optional)
gsutil setmeta -h "Cache-Control:public, max-age=3600" gs://$FE_BUCKET_NAME/index.html
```

### Using Google Cloud Console:
1. Navigate to **Cloud Storage** > **Buckets**
2. Click on `halloween-upload-frontend`
3. Click **UPLOAD FILES**
4. Select `index.html`
5. Click **UPLOAD**

### Access your website:
```
https://storage.googleapis.com/halloween-upload-frontend/index.html
```

---

## Step 6: Update CORS Configuration

Now that you know your frontend URL, update the video bucket CORS:

```bash
cat > cors.json << EOF
[
  {
    "origin": ["https://storage.googleapis.com"],
    "method": ["PUT", "OPTIONS"],
    "responseHeader": ["Content-Type", "Access-Control-Allow-Origin"],
    "maxAgeSeconds": 3600
  }
]
EOF

gsutil cors set cors.json gs://$VIDEO_BUCKET_NAME/
```

---

## Verification Checklist

- [ ] Frontend bucket is publicly accessible
- [ ] Video bucket is private (not public)
- [ ] Cloud Function deploys successfully
- [ ] Cloud Function has `UPLOAD_SECRET_KEY` environment variable set
- [ ] Cloud Function has `VIDEO_BUCKET_NAME` environment variable set
- [ ] Cloud Function service account has Storage Admin role on video bucket
- [ ] CORS is configured on video bucket
- [ ] Frontend `index.html` contains correct Cloud Function URL
- [ ] Frontend is accessible via browser
- [ ] Test upload works with correct secret key
- [ ] Test upload fails with incorrect secret key

---

## Security Notes

1. **Secret Key Management**: The `UPLOAD_SECRET_KEY` should be:
   - Long and random (at least 32 characters)
   - Shared only with authorized participants
   - Changed periodically
   - Never committed to version control

2. **Anonymity**: The system ensures:
   - No IP addresses are logged in the function code
   - UUIDs are cryptographically random
   - No user-identifying information is stored
   - Signed URLs expire quickly (10 minutes)

3. **Access Control**:
   - Frontend bucket: Public read-only
   - Video bucket: Private, accessible only via signed URLs
   - Cloud Function: Public endpoint but requires secret key

---

## Monitoring and Maintenance

### View uploaded videos (Organizer only):
```bash
# List all uploaded videos
gsutil ls gs://$VIDEO_BUCKET_NAME/

# Download a specific video by UUID
gsutil cp gs://$VIDEO_BUCKET_NAME/UUID.mp4 ./
```

### Check Cloud Function logs:
```bash
gcloud functions logs read $FUNCTION_NAME --region=$REGION --gen2 --limit=50
```

### Monitor costs:
- Navigate to **Billing** > **Reports** in Cloud Console
- Set budget alerts in **Billing** > **Budgets & alerts**

---

## Troubleshooting

### CORS Errors:
- Verify CORS configuration: `gsutil cors get gs://$VIDEO_BUCKET_NAME/`
- Ensure origin matches exactly (including protocol)
- Check browser console for specific CORS error messages

### 403 Forbidden on Upload:
- Verify Cloud Function service account has Storage Admin role
- Check signed URL hasn't expired
- Verify bucket name in environment variable is correct

### 401 Unauthorized from Function:
- Verify secret key matches between frontend input and function env var
- Check environment variables are set: `gcloud functions describe $FUNCTION_NAME --region=$REGION --gen2`

### Function Deployment Fails:
- Verify billing is enabled
- Check required APIs are enabled:
  - Cloud Functions API
  - Cloud Build API
  - Cloud Storage API
- Verify sufficient IAM permissions for deployment

---

## Cost Estimates

Estimated monthly costs for moderate usage (100 uploads/month, 50MB average):
- Cloud Storage: $0.10 - $1.00
- Cloud Functions: $0.05 - $0.50
- Network egress: $0.50 - $2.00
- **Total: ~$1-4/month**

For detailed pricing: https://cloud.google.com/pricing/calculator
