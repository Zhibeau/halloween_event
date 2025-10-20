/**
 * Halloween Anonymous Video Upload Handler
 *
 * This Cloud Function generates signed upload URLs for anonymous video uploads.
 * It implements custom authentication via a secret key and ensures no identifying
 * information is logged to maintain uploader anonymity.
 *
 * Environment Variables Required:
 * - UPLOAD_SECRET_KEY: Secret key for authentication
 * - VIDEO_BUCKET_NAME: GCS bucket name for video storage
 */

const { Storage } = require('@google-cloud/storage');
const functions = require('@google-cloud/functions-framework');
const crypto = require('crypto');

// Initialize Google Cloud Storage client
const storage = new Storage();

// Read configuration from environment variables
const UPLOAD_SECRET_KEY = process.env.UPLOAD_SECRET_KEY;
const VIDEO_BUCKET_NAME = process.env.VIDEO_BUCKET_NAME;

// Validate environment configuration on cold start
if (!UPLOAD_SECRET_KEY) {
  console.error('CRITICAL: UPLOAD_SECRET_KEY environment variable is not set');
}
if (!VIDEO_BUCKET_NAME) {
  console.error('CRITICAL: VIDEO_BUCKET_NAME environment variable is not set');
}

/**
 * Generate a cryptographically secure UUID v4
 * @returns {string} UUID in format: xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx
 */
function generateSecureUUID() {
  return crypto.randomUUID();
}

/**
 * Constant-time string comparison to prevent timing attacks
 * @param {string} a - First string
 * @param {string} b - Second string
 * @returns {boolean} True if strings match
 */
function secureCompare(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') {
    return false;
  }

  if (a.length !== b.length) {
    return false;
  }

  return crypto.timingSafeEqual(
    Buffer.from(a, 'utf8'),
    Buffer.from(b, 'utf8')
  );
}

/**
 * HTTP Cloud Function entry point
 * Generates a signed upload URL for anonymous video uploads
 *
 * Expected POST body:
 * {
 *   "user_key": "the-secret-key"
 * }
 *
 * Response on success (200):
 * {
 *   "uploadUrl": "https://storage.googleapis.com/...",
 *   "videoId": "uuid-v4"
 * }
 *
 * Response on auth failure (401):
 * {
 *   "error": "Unauthorized"
 * }
 */
functions.http('generateUploadUrl', async (req, res) => {
  // Set CORS headers to allow requests from frontend
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type');

  // Handle preflight OPTIONS request
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }

  // Only accept POST requests
  if (req.method !== 'POST') {
    console.warn('Method not allowed:', req.method);
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    // Validate environment configuration
    if (!UPLOAD_SECRET_KEY || !VIDEO_BUCKET_NAME) {
      console.error('Server misconfiguration: missing environment variables');
      res.status(500).json({ error: 'Server configuration error' });
      return;
    }

    // Extract user-provided key from request body
    const { user_key } = req.body;

    // Validate that user_key was provided
    if (!user_key || typeof user_key !== 'string') {
      // Log without revealing the actual value
      console.warn('Authentication attempt with missing or invalid key format');
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    // Perform constant-time comparison to prevent timing attacks
    if (!secureCompare(user_key, UPLOAD_SECRET_KEY)) {
      // Log failed attempt without revealing any identifying information
      // DO NOT log the user_key, IP address, or any other identifying data
      console.warn('Authentication failed: invalid key');
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    // Authentication successful - generate anonymous identifier
    const videoId = generateSecureUUID();
    const fileName = `${videoId}.mp4`;

    // Log successful authentication WITHOUT any identifying information
    console.info('Signed URL generation initiated for anonymous upload');

    // Get reference to the bucket
    const bucket = storage.bucket(VIDEO_BUCKET_NAME);
    const file = bucket.file(fileName);

    // Configure signed URL options
    const signedUrlOptions = {
      version: 'v4',
      action: 'write',
      expires: Date.now() + 10 * 60 * 1000, // 10 minutes from now
      contentType: 'video/mp4',
      extensionHeaders: {
        'x-goog-content-length-range': '0,524288000' // Max 500MB
      }
    };

    // Generate the signed upload URL
    const [uploadUrl] = await file.getSignedUrl(signedUrlOptions);

    // Log success WITHOUT revealing the videoId or URL
    console.info('Signed URL generated successfully');

    // Return the upload URL and anonymous video ID
    res.status(200).json({
      uploadUrl: uploadUrl,
      videoId: videoId
    });

  } catch (error) {
    // Log error WITHOUT any request-specific information that could identify the user
    console.error('Error generating signed URL:', {
      message: error.message,
      // Only log the error type, not any request data
      errorType: error.constructor.name
    });

    res.status(500).json({
      error: 'Failed to generate upload URL'
    });
  }
});

/**
 * SECURITY NOTES:
 *
 * 1. Anonymity Protection:
 *    - No IP addresses are logged
 *    - No user_key values are logged
 *    - No request headers containing identifying info are logged
 *    - UUIDs are generated using crypto.randomUUID() for cryptographic randomness
 *
 * 2. Authentication:
 *    - Uses constant-time comparison to prevent timing attacks
 *    - Secret key is only stored in environment variables
 *    - Failed auth attempts are logged generically without details
 *
 * 3. Upload Security:
 *    - Signed URLs expire after 10 minutes
 *    - Only PUT method is allowed
 *    - File size is limited to 500MB
 *    - Content-Type is restricted to video/mp4
 *
 * 4. Best Practices:
 *    - CORS is configured to allow frontend access
 *    - Function allows unauthenticated HTTP calls (security is in the code)
 *    - Environment variables are validated on cold start
 *    - All errors return generic messages to prevent information leakage
 */
