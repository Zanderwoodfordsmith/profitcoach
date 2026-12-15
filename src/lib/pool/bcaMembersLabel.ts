/** "3 BCA members left out", for the messages after adding people to a campaign. */
export function bcaMembersLeftOut(count: number): string {
  return `${count.toLocaleString()} BCA ${count === 1 ? "member" : "members"} left out`;
}
