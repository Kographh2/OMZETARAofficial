"use client";

import { useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import {
  CUSTOMER_DISPLAY_READY_EVENT,
  CUSTOMER_DISPLAY_STATE_EVENT,
  customerDisplayChannelName,
  type CustomerDisplayState,
} from "@/lib/customer-display";
import { createBrowserSupabase } from "@/lib/supabase/client";

export type CustomerDisplayConnectionStatus =
  | "disabled"
  | "connecting"
  | "connected"
  | "offline"
  | "error";

export function useCustomerDisplayPublisher(
  channelKey: string | null,
  state: CustomerDisplayState | null,
): CustomerDisplayConnectionStatus {
  const [status, setStatus] = useState<CustomerDisplayConnectionStatus>(
    channelKey ? "connecting" : "disabled",
  );
  const channelRef = useRef<RealtimeChannel | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    if (!channelKey) {
      setStatus("disabled");
      return;
    }
    const supabase = createBrowserSupabase();
    if (!supabase) {
      setStatus("offline");
      return;
    }

    function publish() {
      const channel = channelRef.current;
      const current = stateRef.current;
      if (!channel || !current) return;
      void channel
        .send({
          type: "broadcast",
          event: CUSTOMER_DISPLAY_STATE_EVENT,
          payload: current,
        })
        .catch(() => undefined);
    }

    const channel = supabase
      .channel(customerDisplayChannelName(channelKey), {
        config: { broadcast: { self: false } },
      })
      .on("broadcast", { event: CUSTOMER_DISPLAY_READY_EVENT }, publish)
      .subscribe((next) => {
        if (next === "SUBSCRIBED") {
          setStatus("connected");
          publish();
        } else if (next === "CHANNEL_ERROR" || next === "TIMED_OUT") {
          setStatus("error");
        } else if (next === "CLOSED") {
          setStatus("offline");
        }
      });
    channelRef.current = channel;

    return () => {
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [channelKey]);

  useEffect(() => {
    if (!channelKey || !state) return;
    const channel = channelRef.current;
    if (!channel) return;
    void channel
      .send({
        type: "broadcast",
        event: CUSTOMER_DISPLAY_STATE_EVENT,
        payload: state,
      })
      .catch(() => undefined);
  }, [channelKey, state]);

  return status;
}
