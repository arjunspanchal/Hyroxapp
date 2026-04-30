import * as ImagePicker from 'expo-image-picker';
import { supabase } from './supabase';

/**
 * Launches the image picker, uploads the selected image to Supabase Storage,
 * and updates the user's metadata with the avatar URL.
 * Returns the public URL of the uploaded avatar, or null if cancelled.
 */
export async function pickAndUploadAvatar(userId: string): Promise<string | null> {
  // Request permission
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new Error('Permission to access photo library is required');
  }

  // Launch picker
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ImagePicker.MediaTypeOptions.Images,
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.8,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }

  const asset = result.assets[0];
  const fileExt = asset.uri.split('.').pop()?.toLowerCase() || 'jpg';
  const fileName = `${userId}/avatar.${fileExt}`;

  // Read the file as blob
  const response = await fetch(asset.uri);
  const arrayBuffer = await response.arrayBuffer();

  // Upload to Supabase Storage
  const { error: uploadError } = await supabase.storage
    .from('avatars')
    .upload(fileName, arrayBuffer, {
      contentType: asset.mimeType || `image/${fileExt}`,
      upsert: true,
    });

  if (uploadError) {
    throw new Error(`Upload failed: ${uploadError.message}`);
  }

  // Get public URL
  const { data: urlData } = supabase.storage.from('avatars').getPublicUrl(fileName);
  const publicUrl = urlData.publicUrl;

  // Add cache-busting query param so the new image shows immediately
  const cacheBustedUrl = `${publicUrl}?t=${Date.now()}`;

  // Update profiles table (source of truth for profile fields)
  const { error: updateError } = await supabase
    .from('profiles')
    .update({ avatar_url: cacheBustedUrl })
    .eq('user_id', userId);

  if (updateError) {
    throw new Error(`Failed to update profile: ${updateError.message}`);
  }

  return cacheBustedUrl;
}
