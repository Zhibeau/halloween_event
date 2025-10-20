# Quick Deployment Guide

This guide provides a streamlined deployment process for the Halloween Anonymous Video Upload System.

## Prerequisites Checklist

- [ ] GCP account with billing enabled
- [ ] `gcloud` CLI installed
- [ ] Authenticated with GCP: `gcloud auth login`
- [ ] Project selected: `gcloud config set project YOUR_PROJECT_ID`

## Step-by-Step Deployment

### 1. Set Environment Variables

```bash
export PROJECT_ID="your-gcp-project-id"
export REGION="us-central1"
export FE_BUCKET_NAME="halloween-upload-frontend"
export VIDEO_BUCKET_NAME="halloween-videos-storage"
export FUNCTION_NAME="halloween-upload-handler"
export UPLOAD_SECRET_KEY="your-super-secret-halloween-key-2024"
```

**Important**: Use a strong, random secret key!

### 2. Create GCS Buckets

```bash
# Create frontend bucket
gsutil mb -p $PROJECT_ID -c STANDARD -l $REGION gs://$FE_BUCKET_NAME/

# Create video storage bucket
gsutil mb -p $PROJECT_ID -c STANDARD -l $REGION gs://$VIDEO_BUCKET_NAME/
```

### 3. Configure Frontend Bucket (Public)

```bash
# Make bucket publicly readable
gsutil iam ch allUsers:objectViewer gs://$FE_BUCKET_NAME/

# Configure as static website
gsutil web set -m index.html -e index.html gs://$FE_BUCKET_NAME/
```

### 4. Configure CORS on Video Bucket

```bash
# Create CORS configuration
cat > cors.json << 'EOF'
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

### 5. Deploy Cloud Function

```bash
# Navigate to function directory
cd cloud-function

# Deploy function
gcloud functions deploy $FUNCTION_NAME \
  --gen2 \
  --runtime=nodejs20 \
  --region=$REGION \
  --source=. \
  --entry-point=generateUploadUrl \
  --trigger-http \
  --allow-unauthenticated \
  --set-env-vars UPLOAD_SECRET_KEY="$UPLOAD_SECRET_KEY",VIDEO_BUCKET_NAME="$VIDEO_BUCKET_NAME"

# Return to project root
cd ..
```

### 6. Grant Function Permissions

```bash
# Get function service account
FUNCTION_SA=$(gcloud functions describe $FUNCTION_NAME \
  --region=$REGION \
  --gen2 \
  --format="value(serviceConfig.serviceAccountEmail)")

# Grant Storage Admin role (needed for signed URLs)
gcloud storage buckets add-iam-policy-binding gs://$VIDEO_BUCKET_NAME \
  --member="serviceAccount:$FUNCTION_SA" \
  --role="roles/storage.admin"
```

### 7. Get Cloud Function URL

```bash
FUNCTION_URL=$(gcloud functions describe $FUNCTION_NAME \
  --region=$REGION \
  --gen2 \
  --format="value(serviceConfig.uri)")

echo "=================================================="
echo "Cloud Function URL: $FUNCTION_URL"
echo "=================================================="
echo ""
echo "IMPORTANT: Copy this URL and update frontend/index.html"
echo "Replace 'YOUR_CLOUD_FUNCTION_URL_HERE' with the URL above"
```

### 8. Update Frontend Configuration

**Manual step required:**

1. Open `frontend/index.html` in a text editor
2. Find the line: `const CLOUD_FUNCTION_URL = 'YOUR_CLOUD_FUNCTION_URL_HERE';`
3. Replace `YOUR_CLOUD_FUNCTION_URL_HERE` with your actual function URL
4. Save the file

Example:
```javascript
const CLOUD_FUNCTION_URL = 'https://halloween-upload-handler-abc123-uc.a.run.app';
```

### 9. Upload Frontend

```bash
# Upload HTML file
gsutil cp frontend/index.html gs://$FE_BUCKET_NAME/

# Verify upload
gsutil ls gs://$FE_BUCKET_NAME/
```

### 10. Get Website URL

```bash
WEBSITE_URL="https://storage.googleapis.com/$FE_BUCKET_NAME/index.html"

echo "=================================================="
echo "Your Halloween Upload Site is Ready!"
echo "=================================================="
echo ""
echo "Website URL: $WEBSITE_URL"
echo "Secret Key: $UPLOAD_SECRET_KEY"
echo ""
echo "Share the URL and secret key with participants!"
echo "=================================================="
```

## Verification

Test your deployment:

1. **Open the website URL** in your browser
2. **Enter the secret key** you set in step 1
3. **Select a small test video** (under 10MB for quick testing)
4. **Click "Cast Your Spell!"**
5. **Verify upload completes** and you receive a UUID
6. **Check video uploaded:**
   ```bash
   gsutil ls gs://$VIDEO_BUCKET_NAME/
   ```

## Post-Deployment Tasks

### Share with Participants

Provide participants with:
- Website URL
- Secret key
- Instructions to save their UUID after upload

### Monitor Usage

```bash
# View function logs
gcloud functions logs read $FUNCTION_NAME --region=$REGION --gen2 --limit=20

# Check storage usage
gsutil du -sh gs://$VIDEO_BUCKET_NAME/

# List uploaded videos
gsutil ls gs://$VIDEO_BUCKET_NAME/
```

### Download Videos

```bash
# Download all videos
gsutil -m cp gs://$VIDEO_BUCKET_NAME/*.mp4 ./downloads/

# Download specific video by UUID
gsutil cp gs://$VIDEO_BUCKET_NAME/[UUID].mp4 ./
```

## Common Issues

### Issue: "Permission denied" during deployment

**Solution:**
```bash
# Ensure you're authenticated
gcloud auth login

# Verify project is set
gcloud config list project

# Check IAM permissions
gcloud projects get-iam-policy $PROJECT_ID
```

### Issue: Function deployment takes forever

**Solution:**
- Cloud Build can take 2-5 minutes on first deployment
- Check status: `gcloud functions describe $FUNCTION_NAME --region=$REGION --gen2`
- View build logs in Cloud Console > Cloud Build

### Issue: "Cloud Function URL not configured" error on website

**Solution:**
- Verify you updated `frontend/index.html` with the actual function URL
- Re-upload: `gsutil cp frontend/index.html gs://$FE_BUCKET_NAME/`
- Clear browser cache and reload

### Issue: Upload fails with CORS error

**Solution:**
```bash
# Verify CORS is set
gsutil cors get gs://$VIDEO_BUCKET_NAME/

# If not set, reapply
gsutil cors set cors.json gs://$VIDEO_BUCKET_NAME/
```

### Issue: "Invalid secret key" error

**Solution:**
- Verify the key in environment variable matches what users are entering
- Check function environment variables:
  ```bash
  gcloud functions describe $FUNCTION_NAME --region=$REGION --gen2 --format="json" | grep UPLOAD_SECRET_KEY
  ```
- Update if needed:
  ```bash
  gcloud functions deploy $FUNCTION_NAME --gen2 --region=$REGION --update-env-vars UPLOAD_SECRET_KEY="correct-key"
  ```

## Updating After Deployment

### Change Secret Key

```bash
gcloud functions deploy $FUNCTION_NAME \
  --gen2 \
  --region=$REGION \
  --update-env-vars UPLOAD_SECRET_KEY="new-secret-key"
```

### Update Frontend

```bash
# Edit frontend/index.html, then:
gsutil cp frontend/index.html gs://$FE_BUCKET_NAME/

# Optional: Set cache control to prevent old versions
gsutil setmeta -h "Cache-Control:no-cache, max-age=0" gs://$FE_BUCKET_NAME/index.html
```

### Update Function Code

```bash
cd cloud-function
# Make your changes to index.js

gcloud functions deploy $FUNCTION_NAME \
  --gen2 \
  --runtime=nodejs20 \
  --region=$REGION \
  --source=. \
  --entry-point=generateUploadUrl \
  --trigger-http \
  --allow-unauthenticated

cd ..
```

## Cleanup

When you're done with the event:

```bash
# Delete Cloud Function
gcloud functions delete $FUNCTION_NAME --region=$REGION --gen2 --quiet

# Delete buckets (WARNING: This deletes all uploaded videos!)
gsutil -m rm -r gs://$FE_BUCKET_NAME/
gsutil -m rm -r gs://$VIDEO_BUCKET_NAME/

# Or just make buckets private to preserve data
gsutil iam ch -d allUsers:objectViewer gs://$FE_BUCKET_NAME/
```

## Complete Deployment Script

For convenience, here's a complete script (save as `deploy.sh`):

```bash
#!/bin/bash
set -e

# Configuration
export PROJECT_ID="your-gcp-project-id"
export REGION="us-central1"
export FE_BUCKET_NAME="halloween-upload-frontend"
export VIDEO_BUCKET_NAME="halloween-videos-storage"
export FUNCTION_NAME="halloween-upload-handler"
export UPLOAD_SECRET_KEY="your-super-secret-halloween-key-2024"

echo "Creating buckets..."
gsutil mb -p $PROJECT_ID -c STANDARD -l $REGION gs://$FE_BUCKET_NAME/ || true
gsutil mb -p $PROJECT_ID -c STANDARD -l $REGION gs://$VIDEO_BUCKET_NAME/ || true

echo "Configuring frontend bucket..."
gsutil iam ch allUsers:objectViewer gs://$FE_BUCKET_NAME/
gsutil web set -m index.html -e index.html gs://$FE_BUCKET_NAME/

echo "Configuring CORS..."
cat > cors.json << 'EOF'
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

echo "Deploying Cloud Function..."
cd cloud-function
gcloud functions deploy $FUNCTION_NAME \
  --gen2 \
  --runtime=nodejs20 \
  --region=$REGION \
  --source=. \
  --entry-point=generateUploadUrl \
  --trigger-http \
  --allow-unauthenticated \
  --set-env-vars UPLOAD_SECRET_KEY="$UPLOAD_SECRET_KEY",VIDEO_BUCKET_NAME="$VIDEO_BUCKET_NAME"
cd ..

echo "Granting permissions..."
FUNCTION_SA=$(gcloud functions describe $FUNCTION_NAME --region=$REGION --gen2 --format="value(serviceConfig.serviceAccountEmail)")
gcloud storage buckets add-iam-policy-binding gs://$VIDEO_BUCKET_NAME \
  --member="serviceAccount:$FUNCTION_SA" \
  --role="roles/storage.admin"

echo "Getting URLs..."
FUNCTION_URL=$(gcloud functions describe $FUNCTION_NAME --region=$REGION --gen2 --format="value(serviceConfig.uri)")
WEBSITE_URL="https://storage.googleapis.com/$FE_BUCKET_NAME/index.html"

echo ""
echo "=================================================="
echo "Deployment Complete!"
echo "=================================================="
echo ""
echo "Function URL: $FUNCTION_URL"
echo "Website URL: $WEBSITE_URL"
echo "Secret Key: $UPLOAD_SECRET_KEY"
echo ""
echo "NEXT STEPS:"
echo "1. Update frontend/index.html with the Function URL above"
echo "2. Run: gsutil cp frontend/index.html gs://$FE_BUCKET_NAME/"
echo "3. Share the Website URL and Secret Key with participants"
echo "=================================================="
```

Make it executable and run:
```bash
chmod +x deploy.sh
./deploy.sh
```

## Support

For detailed information, see:
- [README.md](README.md) - Complete documentation
- [GCP_SETUP_GUIDE.md](GCP_SETUP_GUIDE.md) - Detailed setup instructions

For GCP-specific help:
- [Cloud Functions Documentation](https://cloud.google.com/functions/docs)
- [Cloud Storage Documentation](https://cloud.google.com/storage/docs)
