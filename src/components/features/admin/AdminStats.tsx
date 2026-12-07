import { getAdminStats } from "@/actions/adminActions";
import { getAdminBalanceTotals } from "@/actions/balanceActions";
import {
  CheckCircle,
  Clock,
  CreditCard,
  Gift,
  HardHat,
  ShoppingBag,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";

const taka = (n: number) => `৳${Math.round(n).toLocaleString()}`;

export default async function AdminStats() {
  const [statsResponse, balanceResponse] = await Promise.all([
    getAdminStats(),
    getAdminBalanceTotals(),
  ]);

  if (!statsResponse.success || !statsResponse.data) {
    return <div className="text-red-500">Could not load stats</div>;
  }

  const stats = statsResponse.data;
  const balances = balanceResponse.success ? balanceResponse.data : null;

  // Money SE currently holds on behalf of people (owed to them). Read-only;
  // helps reconcile against the real wallet / recharge API balance.
  const balanceCards = balances
    ? [
        {
          title: "Technician Balance",
          value: taka(balances.technician.total),
          hint: `${balances.technician.withBalance} of ${balances.technician.staffCount} technicians hold a balance`,
          icon: Wrench,
          color: "bg-sky-50 text-sky-600",
        },
        {
          title: "Electrician Balance",
          value: taka(balances.electrician.total),
          hint: `${balances.electrician.withBalance} of ${balances.electrician.staffCount} electricians hold a balance`,
          icon: HardHat,
          color: "bg-orange-50 text-orange-600",
        },
        {
          title: "Customer Referral Balance",
          value: taka(balances.customerReferral.total),
          hint: `${balances.customerReferral.withBalance} of ${balances.customerReferral.customerCount} customers hold a balance`,
          icon: Gift,
          color: "bg-emerald-50 text-emerald-600",
        },
        {
          title: "Total Held Balance",
          value: taka(
            balances.technician.total +
              balances.electrician.total +
              balances.customerReferral.total,
          ),
          hint:
            balances.customerDrive.total > 0
              ? `+ ${taka(balances.customerDrive.total)} customer drive wallet (separate)`
              : "Technician + Electrician + Customer referral",
          icon: Wallet,
          color: "bg-rose-50 text-rose-600",
        },
      ]
    : [];

  const cards = [
    {
      title: "Total Services",
      value: stats.totalServices,
      icon: Wrench,
      color: "bg-blue-50 text-blue-600",
    },
    {
      title: "Active Customers",
      value: stats.totalCustomers,
      icon: Users,
      color: "bg-green-50 text-green-600",
    },
    {
      title: "Staff Members",
      value: stats.totalStaff,
      icon: CheckCircle,
      color: "bg-purple-50 text-purple-600",
    },
    {
      title: "Pending Payments",
      value: stats.pendingPayments,
      icon: Clock,
      color: "bg-amber-50 text-amber-600",
    },
    {
      title: "Total Revenue",
      value: `৳${stats.totalRevenue.toLocaleString()}`,
      icon: CreditCard,
      color: "bg-emerald-50 text-emerald-600",
    },
    {
      title: "Active Subs",
      value: stats.activeSubscriptions,
      icon: ShoppingBag,
      color: "bg-indigo-50 text-indigo-600",
    },
  ];

  // Icon + label on top, value on its own full-width row so long amounts
  // (Total Revenue) never get cut on narrow desktop columns.
  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-3 2xl:grid-cols-6 gap-2.5 sm:gap-3 mb-6">
        {cards.map((card, index) => (
          <div
            key={index}
            className="bg-white rounded-md p-3 sm:p-4 shadow-sm border border-gray-100 hover:shadow-md transition-shadow flex flex-col gap-2 min-w-0"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className={`${card.color} size-8 sm:size-9 rounded-md flex items-center justify-center shrink-0`}>
                <card.icon size={18} />
              </span>
              <p className="text-[12.5px] sm:text-sm font-bold text-gray-600 leading-tight">{card.title}</p>
            </div>
            <h3 className="text-xl sm:text-2xl font-extrabold text-gray-900 tabular-nums leading-none break-all">
              {card.value}
            </h3>
          </div>
        ))}
      </div>

      {/* Balance Overview — who holds how much money (staff earnings + customer referral) */}
      <div className="mb-6">
        <div className="flex items-center gap-2 mb-2.5">
          <Wallet size={16} className="text-brand" />
          <h2 className="text-sm sm:text-base font-bold text-brand">
            Balance Overview
          </h2>
          <span className="text-[11px] text-gray-400 font-semibold">
            (money currently held for staff &amp; customers)
          </span>
        </div>
        {balances ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3">
            {balanceCards.map((card, index) => (
              <div
                key={index}
                className="bg-white rounded-md p-3 sm:p-4 shadow-sm border border-gray-100 hover:shadow-md transition-shadow flex flex-col gap-2 min-w-0"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`${card.color} size-8 sm:size-9 rounded-md flex items-center justify-center shrink-0`}>
                    <card.icon size={18} />
                  </span>
                  <p className="text-[12.5px] sm:text-sm font-bold text-gray-600 leading-tight">{card.title}</p>
                </div>
                <h3 className="text-xl sm:text-2xl font-extrabold text-gray-900 tabular-nums leading-none break-all">
                  {card.value}
                </h3>
                <p className="text-[11px] text-gray-400 font-semibold leading-tight">{card.hint}</p>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-red-500 text-sm">Could not load balance totals</div>
        )}
      </div>
    </>
  );
}
