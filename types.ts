
export type Role = 'user' | 'model';

export interface MessagePart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

export interface Message {
  id: string;
  role: Role;
  content: string;
  parts?: MessagePart[];
  timestamp: number;
}

export interface ChatSession {
  id: string;
  title: string;
  messages: Message[];
  updatedAt: number;
}

export interface FileAttachment {
  name: string;
  type: string;
  data: string; // base64
  previewUrl?: string;
}

export interface User {
  id: string;
  name: string;
  username: string;
  email: string;
  password?: string;
  isVerified: boolean;
  avatar?: string;
}
