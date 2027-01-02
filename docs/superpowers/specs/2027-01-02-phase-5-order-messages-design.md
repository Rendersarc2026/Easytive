# Phase 5, part 1: order messages

Approved 2 January 2027. Everything here works without the client: emails stay files in
`server/.outbox/` until we have a sender address. Shiprocket, WhatsApp and real sending come later.

## Why

Only the confirmation is emailed today. Customers hear nothing when an order ships, arrives, is
cancelled or refunded, and a guest who loses the confirmation can't get back to the order.

## Approaches looked at

- **A log table that is also the queue (chosen).** The row is saved in the same transaction as the
  order change, and the existing half-minute timer sends it. Nothing is lost in a crash, and WhatsApp can use it.
- Sending from the button click: simpler, but a restart at that moment loses the email.
- RabbitMQ or `pg-boss`: another moving part, for a few emails per order.

## Messages

Table `shop.message_log`, one row per message: order, channel (`email`), kind, detail, status
(`waiting`, `sending`, `sent`, `failed`, `dropped`), due time, tries, when claimed, when sent.
Neither the text nor the address is stored: the text is written from the order when it is sent.

| Kind | Queued by | Waits | Says |
| --- | --- | --- | --- |
| `confirmed` | `confirm()` | no | as today |
| `shipped` | ship | 5 min | courier, tracking number; if it overtook a cancel request, that too |
| `delivered` | deliver | 5 min | how and until when to ask for a return, if returns are on |
| `cancelled`, `returned` | cancel, return | 5 min | what happens to the money |
| `refunded` | a refund recorded | no | the amount; 5 to 7 working days if paid online |
| `cancel_declined`, `return_accepted`, `return_declined` | staff's answer | no | the answer |
| `link` | the "Track my order" page | no | the link again |

- No email for "packed". Staff's reason for cancelling or returning is never sent: the form promises only staff see it.
- Every email ends with the private order link.
- Queuing a kind drops a waiting one of the same kind (not `refunded`: each has its own amount).
- When due, a `shipped` or `delivered` message whose order is no longer in that status is dropped. This is how Undo works.
- A refund made while the `cancelled` or `returned` email still waits adds no second email: that one says the money was sent.
- Claimed with the order's row locked, so two senders never both send, and a refund can't slip between.
- A failure is tried again after 1, 5, 30, 120 and 720 minutes, then marked `failed`. One cut off by a restart is taken up again after 10 minutes.
- The confirmation moves into the log; `order.emailing_at` and `order.emailed_at` go.

Admin order page: a "Messages" card with what was sent, is waiting or failed. Owners get "Send again" on sent and failed ones.

## Track my order

`/track`: order number and email. The answer is always the same, and the email is sent by the timer, so neither
the words nor the time taken tell whether the order exists. Limits: 20 an hour for each visitor address,
5 for each email address. Linked from the account sign-in form and the "can't show this order" page.

## Refunds that fail at the bank

Razorpay's signed `refund.failed` marks the payment `refund_failed` and the order as owing money again, with a
line in the history. The order page then warns, and the "refund" filter finds it. Razorpay's documents don't say
whether such a refund can be asked for again, so there is no retry button that could pay twice: an owner sorts it
out in the Razorpay dashboard or sends the money by hand, then marks it as sent. Real webhooks still need a public
address to test.

## Work, in order

1. Table, migration, `messages.ts` (queue and send), confirmation moved over. Tests: retry, cut off, two senders at once.
2. Messages for each step, refund and answer. Tests: every kind's text, Undo, redo, refund merged with cancelling, late refund.
3. Admin list and "Send again", owners only.
4. `/track` and its route. Tests: same answer for a wrong number, wrong email and a real order.
5. Failed refunds. Tests: marked once, a repeat ignored, never refunded again by the button, marked as sent by an owner.
6. Typecheck, lint, tests, build, a run in the browser, change log.
