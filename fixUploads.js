import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

// ─── Load .env ───
try {
  const envContent = fs.readFileSync(path.join(process.cwd(), '.env'), 'utf-8');
  envContent.split('\n').forEach(line => {
    const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
    if (match) {
      const key = match[1];
      let value = match[2] || '';
      value = value.replace(/(^['"]|['"]$)/g, '').trim();
      process.env[key] = process.env[key] || value;
    }
  });
} catch(e) {}

const CLOUD_NAME = process.env.CLOUDINARY_CLOUD_NAME;
const API_KEY    = process.env.CLOUDINARY_API_KEY;
const API_SECRET = process.env.CLOUDINARY_API_SECRET;

const dataOutputPath = path.join(process.cwd(), 'src', 'data.json');
const data = JSON.parse(fs.readFileSync(dataOutputPath, 'utf-8'));

async function uploadFile(filePath, publicId) {
  const timestamp = Math.floor(Date.now() / 1000);
  const paramsToSign = `public_id=${publicId}&timestamp=${timestamp}${API_SECRET}`;
  const signature = crypto.createHash('sha1').update(paramsToSign).digest('hex');

  const fileBuffer = fs.readFileSync(filePath);
  const blob = new Blob([fileBuffer]);

  const formData = new FormData();
  formData.append('file', blob, path.basename(filePath));
  formData.append('public_id', publicId);
  formData.append('timestamp', String(timestamp));
  formData.append('api_key', API_KEY);
  formData.append('signature', signature);

  const url = `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`;
  const res = await fetch(url, { method: 'POST', body: formData });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Upload failed: ${res.status} ${text}`);
  }

  const result = await res.json();
  return result.secure_url;
}

async function main() {
  let updatedCount = 0;
  for (const item of data) {
    if (!item.image.startsWith('http')) {
      console.log(`Found failed/unuploaded item: ${item.name} (${item.category})`);
      
      // Determine the original file path. The original script might have left a local path or empty string.
      // Let's search for the actual file in public/sheets/category/
      const catPath = path.join(process.cwd(), 'public', 'sheets', item.category);
      let foundFile = null;
      if (fs.existsSync(catPath)) {
          const files = fs.readdirSync(catPath);
          foundFile = files.find(f => f.startsWith(item.name + '.'));
      }
      
      if (!foundFile) {
          console.error(`❌ Could not find original file for ${item.name}`);
          continue;
      }
      
      const filePath = path.join(catPath, foundFile);
      let cleanName = item.name.replace(/[\s&?#\\%<>+]/g, '_').replace(/_+/g, '_');
      const publicId = `apple_sheets/${item.category}/${cleanName}`;
      
      console.log(`Uploading ${foundFile} as ${publicId}...`);
      try {
          const cloudinaryUrl = await uploadFile(filePath, publicId);
          item.image = cloudinaryUrl;
          item.id = `${item.category}-${cleanName}`;
          updatedCount++;
          console.log(`✅ Uploaded successfully: ${cloudinaryUrl}`);
      } catch(e) {
          console.error(`❌ Failed: ${e.message}`);
      }
    }
  }
  
  if (updatedCount > 0) {
      fs.writeFileSync(dataOutputPath, JSON.stringify(data, null, 2));
      console.log(`\n✅ Saved data.json with ${updatedCount} fixed images.`);
  } else {
      console.log(`\n✅ No failed images found. All images have Cloudinary URLs!`);
  }
}

main();
