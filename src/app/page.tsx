import { HomePage } from "@/components/site/HomePage";
import { getCurrentUser, headerUser } from "@/lib/auth";

export default async function Page() {
  const user = await getCurrentUser();
  return <HomePage user={headerUser(user)} />;
}
