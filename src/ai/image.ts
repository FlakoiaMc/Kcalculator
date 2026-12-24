const LONGEST = 1344;

/**
 * 1 344 px de grand côté, JPEG à 0,8, sans EXIF ni position, dans le bon sens (I2). Lève si le fichier n'est pas une image.
 * Par <img> et non createImageBitmap : toutes les versions d'iOS y suivent l'orientation de la photo.
 */
export async function reducePhoto(file: Blob): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode().catch(() => {
      throw new Error('Image illisible.');
    });
    const { naturalWidth, naturalHeight } = image;
    const scale = Math.min(1, LONGEST / Math.max(naturalWidth, naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(naturalWidth * scale);
    canvas.height = Math.round(naturalHeight * scale);
    const pen = canvas.getContext('2d')!;
    pen.fillStyle = '#fff'; // une capture transparente deviendrait noire
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.imageSmoothingQuality = 'high';
    pen.drawImage(image, 0, 0, canvas.width, canvas.height);
    const small = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.8));
    canvas.width = 0; // iOS garde la mémoire d'un canvas longtemps après
    if (!small) throw new Error('Image illisible.');
    return small;
  } finally {
    URL.revokeObjectURL(url);
  }
}
