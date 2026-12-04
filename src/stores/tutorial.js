import { defineStore } from 'pinia';
import { markTutorialSeen, tutorialAccountId, tutorialRole } from '../services/tutorial';

export const useTutorialStore = defineStore('tutorial', {
  state: () => ({ isOpen: false, role: 'hirer', accountId: '', openedAtPath: '', stepIndex: 0 }),
  actions: {
    open(user, path) {
      this.role = tutorialRole(user);
      this.accountId = tutorialAccountId(user);
      this.openedAtPath = path;
      this.stepIndex = 0;
      this.isOpen = true;
    },
    dismiss(remember = true) {
      if (remember && this.isOpen) markTutorialSeen(this.accountId, this.role);
      this.isOpen = false;
    },
  },
});
