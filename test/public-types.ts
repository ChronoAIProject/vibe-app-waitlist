import { Button, Input, Toast, WaitlistCard, WaitlistModal } from "@godgpt/waitlist-flow";
import type { WaitlistCardProps, WaitlistFormData } from "@godgpt/waitlist-flow";

const onSubmit = (fields: WaitlistFormData): string => fields.EMAIL;
const props: WaitlistCardProps = { isSuccess: false, onSubmit, honeypotFieldName: "company" };
const modal: typeof WaitlistCard = WaitlistModal;

export { Button, Input, Toast, modal, props };
