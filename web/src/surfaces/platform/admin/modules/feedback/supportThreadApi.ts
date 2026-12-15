// SupportThread reads through this seam so tests can drive the conversation
// separately from the inbox's own getAdminFeedback (both hit the same module).
export {
  getAdminFeedback,
  replyToAdminFeedback,
} from '@linearbits/shared/feedback/adminFeedbackApi';
