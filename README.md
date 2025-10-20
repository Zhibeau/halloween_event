# Halloween Anonymous Video Upload System

A complete Google Cloud Platform solution for anonymous video uploads with Halloween theming. This system allows users with a secret key to upload videos anonymously - even the organizer cannot technically link uploaded videos to specific users.

## Features

- **Complete Anonymity**: No IP addresses, emails, or identifying information are logged
- **Secure Authentication**: Secret key-based access with constant-time comparison
- **Direct GCS Upload**: Videos upload directly to Cloud Storage via signed URLs
- **Halloween Theme**: Spooky, fun interface with dark colors, pumpkins, ghosts, and animations
- **UUID Tracking**: Each video gets a cryptographically random UUID as proof of authorship
- **Progress Tracking**: Real-time upload progress with ghostly animations

## Architecture

```
┌─────────────┐         ┌──────────────────┐         ┌─────────────────┐
│   Browser   │────1───>│  Cloud Function  │         │   GCS Bucket    │
│  (Frontend) │<───2────│  (Auth + Sign)   │         │   (Videos)      │
│             │         └──────────────────┘         └─────────────────┘
│             │                                                ^
│             │────────────3: Direct Upload──────────────────┘
└─────────────┘
```

1. User submits secret key to Cloud Function
2. Function validates key and returns signed upload URL + UUID
3. Browser uploads video directly to GCS using signed URL

## Project Structure

```
halloween_event/
├── cloud-function/
│   ├── index.js              # Cloud Function code
│   └── package.json          # Node.js dependencies
├── frontend/
│   └── index.html            # Static website (Halloween themed)
├── GCP_SETUP_GUIDE.md        # Detailed GCP setup instructions
├── README.md                 # This file
└── DEPLOYMENT_GUIDE.md       # Quick deployment guide
```

## Quick Start

### Prerequisites

1. Google Cloud Platform account with billing enabled
2. `gcloud` CLI installed and authenticated
3. Basic knowledge of GCP services

### Deployment Steps

1. **Clone/Download this project**

2. **Set environment variables:**
   ```bash
   export PROJECT_ID="your-gcp-project-id"
   export REGION="us-central1"
   export FE_BUCKET_NAME="halloween-upload-frontend"
   export VIDEO_BUCKET_NAME="halloween-videos-storage"
   export FUNCTION_NAME="halloween-upload-handler"
   export UPLOAD_SECRET_KEY="your-super-secret-halloween-key-2024"
   ```

3. **Follow the detailed setup guide:**
   See [GCP_SETUP_GUIDE.md](GCP_SETUP_GUIDE.md) for complete instructions

4. **Quick deployment commands:**
   ```bash
   # Create buckets
   gsutil mb gs://$FE_BUCKET_NAME/
   gsutil mb gs://$VIDEO_BUCKET_NAME/

   # Configure frontend bucket for public access
   gsutil iam ch allUsers:objectViewer gs://$FE_BUCKET_NAME/

   # Deploy Cloud Function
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

   # Get function URL
   FUNCTION_URL=$(gcloud functions describe $FUNCTION_NAME --region=$REGION --gen2 --format="value(serviceConfig.uri)")
   echo "Function URL: $FUNCTION_URL"

   # Update frontend HTML with function URL
   # Edit frontend/index.html and replace YOUR_CLOUD_FUNCTION_URL_HERE

   # Upload frontend
   gsutil cp ../frontend/index.html gs://$FE_BUCKET_NAME/
   ```

5. **Configure CORS for video bucket:**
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

6. **Access your website:**
   ```
   https://storage.googleapis.com/halloween-upload-frontend/index.html
   ```

## Usage

### For Participants

1. Navigate to the frontend URL
2. Enter the secret key (provided by organizer)
3. Select a video file (max 500MB)
4. Click "Cast Your Spell!"
5. Wait for upload to complete
6. **IMPORTANT**: Save the displayed "Ghostly ID" (UUID) - this is your only proof of authorship

### For Organizers

**Viewing uploaded videos:**
```bash
# List all videos
gsutil ls gs://$VIDEO_BUCKET_NAME/

# Download a specific video
gsutil cp gs://$VIDEO_BUCKET_NAME/[UUID].mp4 ./
```

**Changing the secret key:**
```bash
gcloud functions deploy $FUNCTION_NAME \
  --gen2 \
  --region=$REGION \
  --update-env-vars UPLOAD_SECRET_KEY="new-secret-key"
```

## Security Features

### Anonymity Protection

- **No IP logging**: Function code explicitly avoids logging request IPs
- **No key logging**: User-provided keys are never logged
- **UUID generation**: Uses `crypto.randomUUID()` for cryptographic randomness
- **Minimal logging**: Only generic success/failure messages are logged

### Authentication Security

- **Constant-time comparison**: Prevents timing attacks on secret key
- **Environment-based secrets**: Keys stored in environment variables, not code
- **Generic error messages**: Failed attempts don't reveal why they failed

### Upload Security

- **Time-limited URLs**: Signed URLs expire after 10 minutes
- **Method restriction**: Only PUT requests allowed
- **Size limits**: Max 500MB per video
- **Content-Type validation**: Only video/mp4 content type accepted

## Cost Estimates

For moderate usage (100 uploads/month, 50MB average):

| Service | Estimated Cost |
|---------|---------------|
| Cloud Storage | $0.10 - $1.00 |
| Cloud Functions | $0.05 - $0.50 |
| Network Egress | $0.50 - $2.00 |
| **Total** | **~$1-4/month** |

Use the [GCP Pricing Calculator](https://cloud.google.com/pricing/calculator) for precise estimates.

## Troubleshooting

### "Invalid secret key" error
- Verify you're using the exact key set in the Cloud Function environment
- Check for extra spaces or characters
- Ensure UPLOAD_SECRET_KEY environment variable is set correctly

### CORS errors during upload
- Verify CORS is configured: `gsutil cors get gs://$VIDEO_BUCKET_NAME/`
- Ensure origin matches your frontend URL exactly
- Check browser console for specific CORS error messages

### Upload fails with 403 Forbidden
- Verify Cloud Function service account has Storage Admin role on video bucket
- Check signed URL hasn't expired (10 minute limit)
- Verify VIDEO_BUCKET_NAME environment variable is correct

### "Cloud Function URL not configured" message
- Edit `frontend/index.html`
- Replace `YOUR_CLOUD_FUNCTION_URL_HERE` with actual function URL
- Re-upload: `gsutil cp frontend/index.html gs://$FE_BUCKET_NAME/`

### Function deployment fails
- Ensure billing is enabled on your project
- Check required APIs are enabled:
  - Cloud Functions API
  - Cloud Build API
  - Cloud Storage API
- Verify you have sufficient IAM permissions

## Development

### Local Testing

**Test Cloud Function locally:**
```bash
cd cloud-function
npm install
npx @google-cloud/functions-framework --target=generateUploadUrl
```

**Test with curl:**
```bash
curl -X POST http://localhost:8080 \
  -H "Content-Type: application/json" \
  -d '{"user_key":"your-secret-key"}'
```

### Customization

**Change Halloween theme:**
- Edit `frontend/index.html` CSS section
- Modify colors, fonts, and decorative elements
- Update emoji decorations

**Modify upload limits:**
- Edit `index.js` signedUrlOptions
- Update `x-goog-content-length-range` header
- Update frontend file size validation

**Change video format:**
- Modify `accept="video/*"` in HTML
- Update `contentType` in Cloud Function
- Update file extension logic

## Monitoring

**View Cloud Function logs:**
```bash
gcloud functions logs read $FUNCTION_NAME --region=$REGION --gen2 --limit=50
```

**Monitor costs:**
- Navigate to Cloud Console > Billing > Reports
- Set up budget alerts in Billing > Budgets & alerts

**Check storage usage:**
```bash
gsutil du -sh gs://$VIDEO_BUCKET_NAME/
```

## Cleanup

To delete all resources:
```bash
# Delete Cloud Function
gcloud functions delete $FUNCTION_NAME --region=$REGION --gen2

# Delete buckets and all contents
gsutil -m rm -r gs://$FE_BUCKET_NAME/
gsutil -m rm -r gs://$VIDEO_BUCKET_NAME/
```

## License

This project is provided as-is for educational and event purposes.

## Support

For issues or questions:
1. Check [GCP_SETUP_GUIDE.md](GCP_SETUP_GUIDE.md) for detailed instructions
2. Review the Troubleshooting section above
3. Check Cloud Function logs for error details
4. Verify all environment variables are set correctly

## Privacy Notice

This system is designed to protect participant anonymity. Organizers should:
- Communicate clearly about what data is collected (only videos + UUIDs)
- Explain that UUIDs are the only way to prove authorship
- Not attempt to de-anonymize participants
- Delete videos after the event if promised
- Comply with local privacy laws and regulations
