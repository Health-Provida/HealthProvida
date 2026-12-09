import { supabase } from './supabase';

export const documentTypes = 'application/pdf,image/jpeg,image/png';
export const photoTypes = 'image/jpeg,image/png,image/webp';

export async function uploadApplicationFile(file: File, owner: string, registration: boolean) {
  const accepted = registration ? documentTypes : photoTypes;
  if (!accepted.split(',').includes(file.type) || file.size === 0 || file.size > 5 * 1024 * 1024) {
    throw new Error(registration ? 'Choose a PDF, JPEG or PNG up to 5 MB.' : 'Choose a JPEG, PNG or WebP up to 5 MB.');
  }
  const bucket = registration ? 'registration-documents' : 'provider-uploads';
  const folder = registration ? owner : 'applications/' + owner;
  const path = folder + '/' + crypto.randomUUID() + '.' + file.type.split('/')[1];
  const { error } = await supabase.storage.from(bucket).upload(path, file);
  if (error) throw new Error('Upload failed. Please try again.');
  return path;
}
