import { IMAGE_BUCKET, supabase } from './supabase.js'

// Deletes one question, or every question when no id is given, along with the images.
// Returns the number of rows deleted. No server code checks who may delete: the RLS
// policies in the database decide, and rows the user may not delete are left untouched.
export async function deleteQuestions(id) {
  const request = supabase.from('questions').delete()
  const { data, error } = await (id === undefined ? request.gt('id', 0) : request.eq('id', id)).select('id,image_path')
  if (error) throw new Error(error.message)
  const images = data.map((q) => q.image_path).filter(Boolean)
  if (images.length > 0) {
    const { error: imageError } = await supabase.storage.from(IMAGE_BUCKET).remove(images)
    if (imageError) console.warn('Could not delete the images:', imageError.message)
  }
  return data.length
}
