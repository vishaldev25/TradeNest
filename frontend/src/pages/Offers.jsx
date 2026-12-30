import { API, idOf, money, rowsOf } from "../api.js";
import { useApp } from "../context/AppContext.jsx";
import { useQuery } from "../hooks/useQuery.js";
import {
  Empty,
  ErrorMessage,
  Heading,
  Loading,
} from "../components/common/UI.jsx";

export default function Offers() {
  const { request, profile, notify } = useApp();
  const { result, loading, error, reload } = useQuery(API.offers);

  if (loading) return <Loading label="Loading offers..." />;

  const offers = rowsOf(result, "offers");
  const myId = idOf(profile);

  async function act(offer, action) {
    try {
      await request(API.offerAction(offer._id, action), {
        method: "PATCH",
        body: { revision: offer.revision },
      });
      notify(`Offer ${action}ed`);
      reload();
    } catch (err) {
      notify(err.message);
    }
  }

  return (
    <div>
      <Heading
        title="Price Offers"
        subtitle="Manage your negotiations as a buyer or seller"
      />
      <ErrorMessage error={error} />

      {offers.length === 0 ? (
        <Empty text="No active price offers yet." />
      ) : (
        offers.map((offer) => {
          const isSeller = idOf(offer.sellerId) === myId;
          const canAct = offer.status === "pending";
          return (
            <div key={offer._id} className="panel order-card">
              <div className="flex flex-wrap justify-between items-center gap-3">
                <div>
                  <h3>{offer.productId?.name || "Listing"}</h3>
                  <p className="muted">
                    Offered: <strong>{money(offer.amountPaise)}</strong> ·{" "}
                    {isSeller ? "Incoming offer" : "Your offer"}
                  </p>
                  {offer.message && (
                    <p className="text-sm mt-1">"{offer.message}"</p>
                  )}
                </div>
                <span className="status">{offer.status}</span>
              </div>

              {canAct && isSeller && (
                <div className="flex gap-2 mt-2">
                  <button
                    className="btn btn-small"
                    onClick={() => act(offer, "accept")}
                  >
                    Accept
                  </button>
                  <button
                    className="btn btn-small btn-danger"
                    onClick={() => act(offer, "reject")}
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}