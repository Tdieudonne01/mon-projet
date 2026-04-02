import Dexie, { Table } from 'dexie';

export interface VideoFile {
  id: string;
  name: string;
  blob: Blob;
  type: string;
  size: number;
  createdAt: number;
}

export class VideoDatabase extends Dexie {
  videos!: Table<VideoFile>;

  constructor() {
    super('VideoDatabase');
    this.version(1).stores({
      videos: 'id, name, createdAt'
    });
  }
}

export const videoDb = new VideoDatabase();

export const saveVideo = async (file: File): Promise<string> => {
  const id = crypto.randomUUID();
  await videoDb.videos.add({
    id,
    name: file.name,
    blob: file,
    type: file.type,
    size: file.size,
    createdAt: Date.now()
  });
  return id;
};

export const getVideo = async (id: string): Promise<VideoFile | undefined> => {
  return await videoDb.videos.get(id);
};

export const deleteVideo = async (id: string): Promise<void> => {
  await videoDb.videos.delete(id);
};

export const getAllVideos = async (): Promise<VideoFile[]> => {
  return await videoDb.videos.toArray();
};
