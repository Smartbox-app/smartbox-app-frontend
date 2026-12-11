import { AppUpdateLock } from 'smartbox-types';

export type AppConfigInfo = {
  versions: string[];
  isMaintenance: boolean;
  messages: string[];
  updateLock?: AppUpdateLock;
};
