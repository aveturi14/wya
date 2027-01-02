
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "agent_actions": {
                  Row: {
                    "created_at": string,"decided_at": string | null,"event_id": string,"executed_at": string | null,"expires_at": string,"id": string,"kind": string,"payload": NonNullable<Json>,"result": Json | null,"source": string,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"decided_at"?: string | null,"event_id": string,"executed_at"?: string | null,"expires_at": string,"id"?: string,"kind": string,"payload"?: NonNullable<Json>,"result"?: Json | null,"source"?: string,"status"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"decided_at"?: string | null,"event_id"?: string,"executed_at"?: string | null,"expires_at"?: string,"id"?: string,"kind"?: string,"payload"?: NonNullable<Json>,"result"?: Json | null,"source"?: string,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "agent_actions_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"agent_grants": {
                  Row: {
                    "capability": string,"enabled": boolean,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "capability": string,"enabled"?: boolean,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "capability"?: string,"enabled"?: boolean,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"chat_messages": {
                  Row: {
                    "content": string | null,"created_at": string | null,"data": Json | null,"event_id": string,"id": string,"image_path": string | null,"kind": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "content"?: string | null,"created_at"?: string | null,"data"?: Json | null,"event_id": string,"id"?: string,"image_path"?: string | null,"kind"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "content"?: string | null,"created_at"?: string | null,"data"?: Json | null,"event_id"?: string,"id"?: string,"image_path"?: string | null,"kind"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "chat_messages_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "chat_messages_user_id_profiles_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"chat_reads": {
                  Row: {
                    "event_id": string,"last_read_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "event_id": string,"last_read_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "event_id"?: string,"last_read_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "chat_reads_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"circle_members": {
                  Row: {
                    "added_at": string,"circle_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_at"?: string,"circle_id": string,"user_id": string
                  }
                  Update: {
                    "added_at"?: string,"circle_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "circle_members_circle_id_fkey"
      columns: ["circle_id"]
isOneToOne: false
      referencedRelation: "circles"
      referencedColumns: ["id"]
    }
                  ]
                },"circles": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"owner_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"owner_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"owner_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"collection_requests": {
                  Row: {
                    "collection_id": string,"created_at": string,"decided_at": string | null,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "collection_id": string,"created_at"?: string,"decided_at"?: string | null,"status"?: string,"user_id": string
                  }
                  Update: {
                    "collection_id"?: string,"created_at"?: string,"decided_at"?: string | null,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "collection_requests_collection_id_fkey"
      columns: ["collection_id"]
isOneToOne: false
      referencedRelation: "collections"
      referencedColumns: ["id"]
    }
                  ]
                },"collections": {
                  Row: {
                    "booked_at": string | null,"closed_at": string | null,"created_at": string,"deadline": string,"event_id": string,"funded_at": string | null,"go_ahead_short": boolean,"id": string,"link_code": string,"link_enabled": boolean,"max_people": number | null,"merchant_note": string | null,"message_id": string | null,"min_people": number,"organiser_id": string,"per_person_cents": number,"standalone": boolean,"status": string,"target_cents": number | null,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "booked_at"?: string | null,"closed_at"?: string | null,"created_at"?: string,"deadline": string,"event_id": string,"funded_at"?: string | null,"go_ahead_short"?: boolean,"id"?: string,"link_code"?: string,"link_enabled"?: boolean,"max_people"?: number | null,"merchant_note"?: string | null,"message_id"?: string | null,"min_people": number,"organiser_id": string,"per_person_cents": number,"standalone"?: boolean,"status"?: string,"target_cents"?: number | null,"title": string
                  }
                  Update: {
                    "booked_at"?: string | null,"closed_at"?: string | null,"created_at"?: string,"deadline"?: string,"event_id"?: string,"funded_at"?: string | null,"go_ahead_short"?: boolean,"id"?: string,"link_code"?: string,"link_enabled"?: boolean,"max_people"?: number | null,"merchant_note"?: string | null,"message_id"?: string | null,"min_people"?: number,"organiser_id"?: string,"per_person_cents"?: number,"standalone"?: boolean,"status"?: string,"target_cents"?: number | null,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "collections_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "collections_message_id_fkey"
      columns: ["message_id"]
isOneToOne: false
      referencedRelation: "chat_messages"
      referencedColumns: ["id"]
    }
                  ]
                },"event_blocks": {
                  Row: {
                    "created_at": string,"event_id": string,"place": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event_id": string,"place": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"event_id"?: string,"place"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_blocks_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"event_invites": {
                  Row: {
                    "code": string,"created_at": string,"event_id": string,"expires_at": string | null,"max_uses": number | null,"requires_approval": boolean,"uses": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string,"created_at"?: string,"event_id": string,"expires_at"?: string | null,"max_uses"?: number | null,"requires_approval"?: boolean,"uses"?: number
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"event_id"?: string,"expires_at"?: string | null,"max_uses"?: number | null,"requires_approval"?: boolean,"uses"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_invites_event_id_fkey"
      columns: ["event_id"]
isOneToOne: true
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"event_personal_invites": {
                  Row: {
                    "code": string,"created_at": string,"created_by": string,"event_id": string,"label": string | null,"used_at": string | null,"used_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string,"created_at"?: string,"created_by": string,"event_id": string,"label"?: string | null,"used_at"?: string | null,"used_by"?: string | null
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"created_by"?: string,"event_id"?: string,"label"?: string | null,"used_at"?: string | null,"used_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_personal_invites_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"event_removed_guests": {
                  Row: {
                    "event_id": string,"removed_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "event_id": string,"removed_at"?: string,"user_id": string
                  }
                  Update: {
                    "event_id"?: string,"removed_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_removed_guests_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"event_slots": {
                  Row: {
                    "created_at": string,"ends_at": string | null,"event_id": string,"id": string,"label": string | null,"starts_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"ends_at"?: string | null,"event_id": string,"id"?: string,"label"?: string | null,"starts_at": string
                  }
                  Update: {
                    "created_at"?: string,"ends_at"?: string | null,"event_id"?: string,"id"?: string,"label"?: string | null,"starts_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_slots_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"events": {
                  Row: {
                    "address": string,"allow_guest_invites": boolean,"contact_numbers": (string)[] | null,"cover_image": string | null,"created_at": string | null,"cutoff_hours": number,"date": string,"deposit_cents": number,"deposit_mode": string,"description": string | null,"dress_code": string | null,"end_date": string | null,"host_id": string,"id": string,"invite_note": string | null,"kind": string,"latitude": number | null,"longitude": number | null,"max_guests": number | null,"notes": string | null,"poster_line": string | null,"stickers": (string)[],"theme": string,"title": string,"venue_images": (string)[] | null,"venue_name": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address": string,"allow_guest_invites"?: boolean,"contact_numbers"?: (string)[] | null,"cover_image"?: string | null,"created_at"?: string | null,"cutoff_hours"?: number,"date": string,"deposit_cents"?: number,"deposit_mode"?: string,"description"?: string | null,"dress_code"?: string | null,"end_date"?: string | null,"host_id": string,"id"?: string,"invite_note"?: string | null,"kind"?: string,"latitude"?: number | null,"longitude"?: number | null,"max_guests"?: number | null,"notes"?: string | null,"poster_line"?: string | null,"stickers"?: (string)[],"theme"?: string,"title": string,"venue_images"?: (string)[] | null,"venue_name"?: string | null
                  }
                  Update: {
                    "address"?: string,"allow_guest_invites"?: boolean,"contact_numbers"?: (string)[] | null,"cover_image"?: string | null,"created_at"?: string | null,"cutoff_hours"?: number,"date"?: string,"deposit_cents"?: number,"deposit_mode"?: string,"description"?: string | null,"dress_code"?: string | null,"end_date"?: string | null,"host_id"?: string,"id"?: string,"invite_note"?: string | null,"kind"?: string,"latitude"?: number | null,"longitude"?: number | null,"max_guests"?: number | null,"notes"?: string | null,"poster_line"?: string | null,"stickers"?: (string)[],"theme"?: string,"title"?: string,"venue_images"?: (string)[] | null,"venue_name"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"hidden_people": {
                  Row: {
                    "created_at": string,"hidden_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"hidden_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"hidden_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"host_mutes": {
                  Row: {
                    "created_at": string,"host_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"host_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"host_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"link_declines": {
                  Row: {
                    "code": string,"created_at": string,"event_id": string,"id": string,"name": string | null,"note": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"event_id": string,"id"?: string,"name"?: string | null,"note"?: string | null
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"event_id"?: string,"id"?: string,"name"?: string | null,"note"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "link_declines_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "actor_id": string | null,"created_at": string,"data": NonNullable<Json>,"event_id": string | null,"id": string,"read_at": string | null,"type": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"event_id"?: string | null,"id"?: string,"read_at"?: string | null,"type": string,"user_id": string
                  }
                  Update: {
                    "actor_id"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"event_id"?: string | null,"id"?: string,"read_at"?: string | null,"type"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"obligation_events": {
                  Row: {
                    "actor_id": string | null,"amount_cents": number,"created_at": string,"event": string,"id": string,"obligation_id": string,"paid_via": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"amount_cents": number,"created_at"?: string,"event": string,"id"?: string,"obligation_id": string,"paid_via"?: string | null
                  }
                  Update: {
                    "actor_id"?: string | null,"amount_cents"?: number,"created_at"?: string,"event"?: string,"id"?: string,"obligation_id"?: string,"paid_via"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "obligation_events_obligation_id_fkey"
      columns: ["obligation_id"]
isOneToOne: false
      referencedRelation: "obligations"
      referencedColumns: ["id"]
    }
                  ]
                },"obligations": {
                  Row: {
                    "amount_cents": number,"collection_id": string | null,"confirmed_at": string | null,"created_at": string,"currency": string,"event_id": string,"excuse": string | null,"excuse_declined": boolean,"excuse_prompted_at": string | null,"former_collection_id": string | null,"guest_id": string,"host_id": string,"id": string,"kind": string,"paid_at": string | null,"paid_via": string | null,"reason": string,"reference": string,"refund_refused_at": string | null,"refund_requested_at": string | null,"refunded_at": string | null,"resolved_at": string | null,"split_id": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"collection_id"?: string | null,"confirmed_at"?: string | null,"created_at"?: string,"currency"?: string,"event_id": string,"excuse"?: string | null,"excuse_declined"?: boolean,"excuse_prompted_at"?: string | null,"former_collection_id"?: string | null,"guest_id": string,"host_id": string,"id"?: string,"kind"?: string,"paid_at"?: string | null,"paid_via"?: string | null,"reason": string,"reference"?: string,"refund_refused_at"?: string | null,"refund_requested_at"?: string | null,"refunded_at"?: string | null,"resolved_at"?: string | null,"split_id"?: string | null,"status"?: string
                  }
                  Update: {
                    "amount_cents"?: number,"collection_id"?: string | null,"confirmed_at"?: string | null,"created_at"?: string,"currency"?: string,"event_id"?: string,"excuse"?: string | null,"excuse_declined"?: boolean,"excuse_prompted_at"?: string | null,"former_collection_id"?: string | null,"guest_id"?: string,"host_id"?: string,"id"?: string,"kind"?: string,"paid_at"?: string | null,"paid_via"?: string | null,"reason"?: string,"reference"?: string,"refund_refused_at"?: string | null,"refund_requested_at"?: string | null,"refunded_at"?: string | null,"resolved_at"?: string | null,"split_id"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "obligations_collection_id_fkey"
      columns: ["collection_id"]
isOneToOne: false
      referencedRelation: "collections"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "obligations_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "obligations_former_collection_id_fkey"
      columns: ["former_collection_id"]
isOneToOne: false
      referencedRelation: "collections"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "obligations_split_id_fkey"
      columns: ["split_id"]
isOneToOne: false
      referencedRelation: "split_bills"
      referencedColumns: ["id"]
    }
                  ]
                },"payment_methods": {
                  Row: {
                    "created_at": string,"provider": string,"updated_at": string,"user_id": string,"value": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"provider": string,"updated_at"?: string,"user_id"?: string,"value": string
                  }
                  Update: {
                    "created_at"?: string,"provider"?: string,"updated_at"?: string,"user_id"?: string,"value"?: string
                  }
                  Relationships: [
                    
                  ]
                },"photos": {
                  Row: {
                    "created_at": string,"event_id": string,"height": number,"id": string,"path": string,"thumb_path": string,"user_id": string,"width": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event_id": string,"height": number,"id": string,"path": string,"thumb_path": string,"user_id": string,"width": number
                  }
                  Update: {
                    "created_at"?: string,"event_id"?: string,"height"?: number,"id"?: string,"path"?: string,"thumb_path"?: string,"user_id"?: string,"width"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "photos_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"plan_items": {
                  Row: {
                    "created_at": string,"created_by": string,"duration_minutes": number,"event_id": string,"fixed_start": string | null,"id": string,"position": number,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by": string,"duration_minutes": number,"event_id": string,"fixed_start"?: string | null,"id"?: string,"position": number,"title": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string,"duration_minutes"?: number,"event_id"?: string,"fixed_start"?: string | null,"id"?: string,"position"?: number,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "plan_items_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"poll_votes": {
                  Row: {
                    "created_at": string,"event_id": string,"message_id": string,"option_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event_id": string,"message_id": string,"option_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"event_id"?: string,"message_id"?: string,"option_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "poll_votes_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "poll_votes_message_id_fkey"
      columns: ["message_id"]
isOneToOne: false
      referencedRelation: "chat_messages"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_url": string | null,"created_at": string | null,"email_reminders": boolean,"full_name": string | null,"id": string,"is_demo": boolean,"phone": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_url"?: string | null,"created_at"?: string | null,"email_reminders"?: boolean,"full_name"?: string | null,"id": string,"is_demo"?: boolean,"phone"?: string | null
                  }
                  Update: {
                    "avatar_url"?: string | null,"created_at"?: string | null,"email_reminders"?: boolean,"full_name"?: string | null,"id"?: string,"is_demo"?: boolean,"phone"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"receipt_claims": {
                  Row: {
                    "created_at": string,"event_id": string,"item_id": string,"receipt_id": string,"units": number | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event_id": string,"item_id": string,"receipt_id": string,"units"?: number | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"event_id"?: string,"item_id"?: string,"receipt_id"?: string,"units"?: number | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "receipt_claims_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "receipt_claims_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "receipt_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "receipt_claims_receipt_id_fkey"
      columns: ["receipt_id"]
isOneToOne: false
      referencedRelation: "receipts"
      referencedColumns: ["id"]
    }
                  ]
                },"receipt_confirmations": {
                  Row: {
                    "confirmed_at": string,"event_id": string,"receipt_id": string,"share_cents": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "confirmed_at"?: string,"event_id": string,"receipt_id": string,"share_cents": number,"user_id": string
                  }
                  Update: {
                    "confirmed_at"?: string,"event_id"?: string,"receipt_id"?: string,"share_cents"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "receipt_confirmations_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "receipt_confirmations_receipt_id_fkey"
      columns: ["receipt_id"]
isOneToOne: false
      referencedRelation: "receipts"
      referencedColumns: ["id"]
    }
                  ]
                },"receipt_items": {
                  Row: {
                    "amount_cents": number,"event_id": string,"flagged": boolean,"id": string,"kind": string,"name": string,"position": number,"quantity": number,"rate_bp": number | null,"receipt_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"event_id": string,"flagged"?: boolean,"id"?: string,"kind"?: string,"name": string,"position"?: number,"quantity"?: number,"rate_bp"?: number | null,"receipt_id": string
                  }
                  Update: {
                    "amount_cents"?: number,"event_id"?: string,"flagged"?: boolean,"id"?: string,"kind"?: string,"name"?: string,"position"?: number,"quantity"?: number,"rate_bp"?: number | null,"receipt_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "receipt_items_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "receipt_items_receipt_id_fkey"
      columns: ["receipt_id"]
isOneToOne: false
      referencedRelation: "receipts"
      referencedColumns: ["id"]
    }
                  ]
                },"receipts": {
                  Row: {
                    "created_at": string,"currency": string,"description": string,"event_id": string,"gst_included_cents": number | null,"id": string,"image_path": string | null,"merchant": string | null,"message_id": string | null,"payer_id": string,"printed_subtotal_cents": number | null,"ready_notified_at": string | null,"scan_source": string | null,"sent_at": string | null,"split_id": string | null,"status": string,"total_cents": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"currency"?: string,"description": string,"event_id": string,"gst_included_cents"?: number | null,"id"?: string,"image_path"?: string | null,"merchant"?: string | null,"message_id"?: string | null,"payer_id": string,"printed_subtotal_cents"?: number | null,"ready_notified_at"?: string | null,"scan_source"?: string | null,"sent_at"?: string | null,"split_id"?: string | null,"status"?: string,"total_cents"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"currency"?: string,"description"?: string,"event_id"?: string,"gst_included_cents"?: number | null,"id"?: string,"image_path"?: string | null,"merchant"?: string | null,"message_id"?: string | null,"payer_id"?: string,"printed_subtotal_cents"?: number | null,"ready_notified_at"?: string | null,"scan_source"?: string | null,"sent_at"?: string | null,"split_id"?: string | null,"status"?: string,"total_cents"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "receipts_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "receipts_message_id_fkey"
      columns: ["message_id"]
isOneToOne: false
      referencedRelation: "chat_messages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "receipts_split_id_fkey"
      columns: ["split_id"]
isOneToOne: false
      referencedRelation: "split_bills"
      referencedColumns: ["id"]
    }
                  ]
                },"reports": {
                  Row: {
                    "content": string | null,"created_at": string,"event_id": string,"id": string,"image_path": string | null,"kind": string,"note": string | null,"reported_id": string,"reported_is_host": boolean,"reporter_id": string,"reviewed_at": string | null,"serious": boolean | null,"target_id": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content"?: string | null,"created_at"?: string,"event_id": string,"id"?: string,"image_path"?: string | null,"kind": string,"note"?: string | null,"reported_id": string,"reported_is_host": boolean,"reporter_id": string,"reviewed_at"?: string | null,"serious"?: never,"target_id": string,"type": string
                  }
                  Update: {
                    "content"?: string | null,"created_at"?: string,"event_id"?: string,"id"?: string,"image_path"?: string | null,"kind"?: string,"note"?: string | null,"reported_id"?: string,"reported_is_host"?: boolean,"reporter_id"?: string,"reviewed_at"?: string | null,"serious"?: never,"target_id"?: string,"type"?: string
                  }
                  Relationships: [
                    
                  ]
                },"rsvps": {
                  Row: {
                    "additional_details": string | null,"answered_for": string | null,"attendance_marked_at": string | null,"attended": boolean | null,"checked_in_at": string | null,"created_at": string | null,"event_id": string,"id": string,"maybe_reminded_at": string | null,"nudged_at": string | null,"pledge_cents": number | null,"reanswered_for": string | null,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "additional_details"?: string | null,"answered_for"?: string | null,"attendance_marked_at"?: string | null,"attended"?: boolean | null,"checked_in_at"?: string | null,"created_at"?: string | null,"event_id": string,"id"?: string,"maybe_reminded_at"?: string | null,"nudged_at"?: string | null,"pledge_cents"?: number | null,"reanswered_for"?: string | null,"status": string,"user_id": string
                  }
                  Update: {
                    "additional_details"?: string | null,"answered_for"?: string | null,"attendance_marked_at"?: string | null,"attended"?: boolean | null,"checked_in_at"?: string | null,"created_at"?: string | null,"event_id"?: string,"id"?: string,"maybe_reminded_at"?: string | null,"nudged_at"?: string | null,"pledge_cents"?: number | null,"reanswered_for"?: string | null,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "rsvps_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rsvps_user_id_profiles_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"slot_votes": {
                  Row: {
                    "answer": string,"event_id": string,"slot_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answer": string,"event_id": string,"slot_id": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "answer"?: string,"event_id"?: string,"slot_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "slot_votes_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "slot_votes_slot_id_fkey"
      columns: ["slot_id"]
isOneToOne: false
      referencedRelation: "event_slots"
      referencedColumns: ["id"]
    }
                  ]
                },"split_bills": {
                  Row: {
                    "created_at": string,"currency": string,"description": string,"event_id": string,"id": string,"message_id": string | null,"payer_id": string,"payer_share_cents": number,"status": string,"total_cents": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"currency"?: string,"description": string,"event_id": string,"id"?: string,"message_id"?: string | null,"payer_id": string,"payer_share_cents"?: number,"status"?: string,"total_cents": number
                  }
                  Update: {
                    "created_at"?: string,"currency"?: string,"description"?: string,"event_id"?: string,"id"?: string,"message_id"?: string | null,"payer_id"?: string,"payer_share_cents"?: number,"status"?: string,"total_cents"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "split_bills_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "split_bills_message_id_fkey"
      columns: ["message_id"]
isOneToOne: false
      referencedRelation: "chat_messages"
      referencedColumns: ["id"]
    }
                  ]
                },"wallet_entries": {
                  Row: {
                    "amount_cents": number,"created_at": string,"id": number,"txn_id": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"created_at"?: string,"id"?: never,"txn_id": string,"user_id"?: string | null
                  }
                  Update: {
                    "amount_cents"?: number,"created_at"?: string,"id"?: never,"txn_id"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "wallet_entries_txn_id_fkey"
      columns: ["txn_id"]
isOneToOne: false
      referencedRelation: "wallet_txns"
      referencedColumns: ["id"]
    }
                  ]
                },"wallet_methods": {
                  Row: {
                    "brand": string | null,"created_at": string,"exp_month": number | null,"exp_year": number | null,"id": string,"is_default": boolean,"kind": string,"label": string | null,"last4": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand"?: string | null,"created_at"?: string,"exp_month"?: number | null,"exp_year"?: number | null,"id"?: string,"is_default"?: boolean,"kind": string,"label"?: string | null,"last4"?: string | null,"user_id": string
                  }
                  Update: {
                    "brand"?: string | null,"created_at"?: string,"exp_month"?: number | null,"exp_year"?: number | null,"id"?: string,"is_default"?: boolean,"kind"?: string,"label"?: string | null,"last4"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"wallet_txns": {
                  Row: {
                    "amount_cents": number,"created_at": string,"created_by": string,"description": string | null,"id": string,"kind": string,"method_id": string | null,"obligation_id": string | null,"to_user": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"created_at"?: string,"created_by": string,"description"?: string | null,"id"?: string,"kind": string,"method_id"?: string | null,"obligation_id"?: string | null,"to_user"?: string | null
                  }
                  Update: {
                    "amount_cents"?: number,"created_at"?: string,"created_by"?: string,"description"?: string | null,"id"?: string,"kind"?: string,"method_id"?: string | null,"obligation_id"?: string | null,"to_user"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "wallet_txns_method_id_fkey"
      columns: ["method_id"]
isOneToOne: false
      referencedRelation: "wallet_methods"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wallet_txns_obligation_id_fkey"
      columns: ["obligation_id"]
isOneToOne: false
      referencedRelation: "obligations"
      referencedColumns: ["id"]
    }
                  ]
                },"wallets": {
                  Row: {
                    "balance_cents": number,"currency": string,"test_reset_at": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "balance_cents"?: number,"currency"?: string,"test_reset_at"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "balance_cents"?: number,"currency"?: string,"test_reset_at"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_invite":
{ Args: { "p_code": string }; Returns: string
                           },
"add_circle_member":
{ Args: { "p_circle_id": string,"p_user_id": string }; Returns: undefined
                           },
"add_photo":
{ Args: { "p_event_id": string,"p_height": number,"p_photo_id": string,"p_width": number }; Returns: {
              "created_at": string,
"event_id": string,
"height": number,
"id": string,
"path": string,
"thumb_path": string,
"user_id": string,
"width": number
            }
                          SetofOptions: {
        from: "*"
        to: "photos"
        isOneToOne: true
        isSetofReturn: false
      } },
"add_plan_item":
{ Args: { "p_duration_minutes": number,"p_event_id": string,"p_fixed_start"?: string,"p_title": string }; Returns: string
                           },
"add_slots":
{ Args: { "p_event_id": string,"p_slots": Json }; Returns: (string)[]
                           },
"add_wallet_method":
{ Args: { "p_brand"?: string,"p_exp_month"?: number,"p_exp_year"?: number,"p_kind": string,"p_label"?: string,"p_last4"?: string }; Returns: string
                           },
"allow_auth_email":
{ Args: { "p_account"?: string,"p_emails": (string)[],"p_kinds": (string)[] }; Returns: undefined
                           },
"approve_action":
{ Args: { "p_action_id": string }; Returns: Json
                           },
"approve_join":
{ Args: { "p_event_id": string,"p_user_id": string }; Returns: undefined
                           },
"approve_request":
{ Args: { "p_collection_id": string,"p_user_id": string }; Returns: string
                           },
"begin_receipt_scan":
{ Args: { "p_receipt_id": string }; Returns: string
                           },
"cancel_action":
{ Args: { "p_action_id": string }; Returns: undefined
                           },
"cancel_collection":
{ Args: { "p_id": string }; Returns: undefined
                           },
"cancel_receipt":
{ Args: { "p_receipt_id": string }; Returns: undefined
                           },
"cancel_split":
{ Args: { "p_split_id": string }; Returns: undefined
                           },
"check_in":
{ Args: { "p_event_id": string }; Returns: string
                           },
"claim_emails":
{ Args: { "p_limit"?: number }; Returns: {
              "about_host": boolean,"actor_name": string,"answer": string,"collection_id": string,"event_id": string,"event_title": string,"moved_from": string,"moved_to": string,"obligation_id": string,"obligation_kind": string,"outbox_id": string,"place_changed": boolean,"report_id": string,"report_kind": string,"report_type": string,"serious": boolean,"to_email": string,"type": string
            }[]
                           },
"claim_paid":
{ Args: { "p_obligation_id": string }; Returns: undefined
                           },
"clear_test_notifications":
{ Args: { "p_since"?: string }; Returns: number
                           },
"close_poll":
{ Args: { "p_message_id": string }; Returns: undefined
                           },
"confirm_receipt_share":
{ Args: { "p_expected_cents": number,"p_receipt_id": string }; Returns: undefined
                           },
"confirm_received":
{ Args: { "p_obligation_id": string }; Returns: undefined
                           },
"create_bill":
{ Args: { "p_description"?: string,"p_event_id": string,"p_items": Json,"p_total_cents": number }; Returns: string
                           },
"create_circle":
{ Args: { "p_name": string }; Returns: string
                           },
"create_collection":
{ Args: { "p_deadline": string,"p_event_id": string,"p_max_people"?: number,"p_merchant_note"?: string,"p_min_people": number,"p_per_person_cents": number,"p_target_cents"?: number,"p_title": string }; Returns: string
                           },
"create_event":
{ Args: { "p_event": Json,"p_link"?: Json,"p_slots"?: Json }; Returns: string
                           },
"create_personal_invite":
{ Args: { "p_event_id": string,"p_label"?: string }; Returns: string
                           },
"create_poll":
{ Args: { "p_event_id": string,"p_multi"?: boolean,"p_options": (string)[],"p_question": string }; Returns: string
                           },
"create_receipt":
{ Args: { "p_description"?: string,"p_event_id": string,"p_image_path"?: string }; Returns: string
                           },
"create_split":
{ Args: { "p_description": string,"p_event_id": string,"p_participants"?: (string)[],"p_shares"?: Json,"p_total_cents": number }; Returns: string
                           },
"create_standalone_collection":
{ Args: { "p_deadline": string,"p_max_people"?: number,"p_merchant_note"?: string,"p_min_people": number,"p_per_person_cents": number,"p_target_cents"?: number,"p_title": string }; Returns: string
                           },
"decline_invite":
{ Args: { "p_code": string,"p_name"?: string,"p_note"?: string }; Returns: undefined
                           },
"decline_join":
{ Args: { "p_event_id": string,"p_user_id": string }; Returns: undefined
                           },
"decline_request":
{ Args: { "p_collection_id": string,"p_user_id": string }; Returns: undefined
                           },
"delay_plan_item":
{ Args: { "p_item_id": string,"p_minutes": number }; Returns: undefined
                           },
"delete_circle":
{ Args: { "p_circle_id": string }; Returns: undefined
                           },
"delete_event":
{ Args: { "p_event_id": string }; Returns: (string)[]
                           },
"delete_my_account":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"delete_photo":
{ Args: { "p_photo_id": string }; Returns: {
              "path": string,"thumb_path": string
            }[]
                           },
"dispute_payment":
{ Args: { "p_obligation_id": string }; Returns: undefined
                           },
"edit_receipt_item":
{ Args: { "p_amount_cents"?: number,"p_delete"?: boolean,"p_item_id"?: string,"p_kind"?: string,"p_name"?: string,"p_quantity"?: number,"p_rate_bp"?: number,"p_receipt_id": string }; Returns: string
                           },
"event_delete_block":
{ Args: { "p_event_id": string }; Returns: string
                           },
"export_my_data":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"extend_deadline":
{ Args: { "p_deadline": string,"p_id": string }; Returns: undefined
                           },
"get_access_gaps":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"get_album":
{ Args: { "p_event_id": string }; Returns: Json
                           },
"get_collect_stats":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_collection":
{ Args: { "p_id": string }; Returns: Json
                           },
"get_collection_preview":
{ Args: { "p_code": string }; Returns: Json
                           },
"get_email_reminders":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"get_event_addresses":
{ Args: { "p_event_ids": (string)[] }; Returns: {
              "address": string,"event_id": string
            }[]
                           },
"get_event_blocks":
{ Args: { "p_event": string }; Returns: {
              "place": string,"user_id": string
            }[]
                           },
"get_event_contacts":
{ Args: { "p_event_ids": (string)[] }; Returns: {
              "contact_numbers": (string)[],"event_id": string
            }[]
                           },
"get_guest_list":
{ Args: { "p_event_id": string }; Returns: {
              "additional_details": string,"attended": boolean,"avatar_url": string,"checked_in_at": string,"full_name": string,"no_account": boolean,"pledge_cents": number,"reliability": Json,"status": string,"user_id": string
            }[]
                           },
"get_hidden_people":
{ Args: Record<PropertyKey, never>; Returns: {
              "avatar_url": string,"full_name": string,"user_id": string
            }[]
                           },
"get_host_record":
{ Args: { "p_host_id": string }; Returns: {
              "cancelled_late": number,"happened": number,"hosted": number
            }[]
                           },
"get_invite_code":
{ Args: { "p_event_id": string }; Returns: string
                           },
"get_invite_preview":
{ Args: { "p_code": string }; Returns: {
              "cover_image": string,"cutoff_hours": number,"date": string,"deposit_cents": number,"deposit_mode": string,"event_id": string,"going_count": number,"host_name": string,"kind": string,"link_status": string,"maybe_count": number,"poster_line": string,"requires_approval": boolean,"stickers": (string)[],"theme": string,"title": string,"venue_name": string
            }[]
                           },
"get_invite_preview_v2":
{ Args: { "p_code": string }; Returns: {
              "cover_image": string,"cutoff_hours": number,"date": string,"deposit_cents": number,"deposit_mode": string,"event_id": string,"going_count": number,"host_name": string,"invite_note": string,"kind": string,"link_status": string,"maybe_count": number,"poster_line": string,"requires_approval": boolean,"stickers": (string)[],"theme": string,"title": string,"venue_name": string
            }[]
                           },
"get_invite_preview_v3":
{ Args: { "p_code": string }; Returns: {
              "collect_cents": number,"collect_deadline": string,"cover_image": string,"cutoff_hours": number,"date": string,"deposit_cents": number,"deposit_mode": string,"event_id": string,"going_count": number,"host_name": string,"invite_note": string,"kind": string,"link_status": string,"maybe_count": number,"poster_line": string,"requires_approval": boolean,"stickers": (string)[],"theme": string,"title": string,"venue_name": string
            }[]
                           },
"get_my_albums":
{ Args: Record<PropertyKey, never>; Returns: {
              "cover_image": string,"event_id": string,"is_open": boolean,"photo_count": number,"starts_at": string,"theme": string,"thumb_paths": (string)[],"title": string
            }[]
                           },
"get_my_chats":
{ Args: Record<PropertyKey, never>; Returns: {
              "cover_image": string,"date": string,"event_id": string,"last_message": string,"last_message_at": string,"last_sender_id": string,"last_sender_name": string,"theme": string,"title": string,"unread": number
            }[]
                           },
"get_my_collections":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_my_dues":
{ Args: { "p_event_id"?: string }; Returns: Json
                           },
"get_my_obligations":
{ Args: Record<PropertyKey, never>; Returns: {
              "amount_cents": number,"collection_id": string,"confirmed_at": string,"created_at": string,"currency": string,"description": string,"event_date": string,"event_id": string,"event_theme": string,"event_title": string,"excuse": string,"excuse_declined": boolean,"id": string,"kind": string,"other_name": string,"other_user_id": string,"paid_at": string,"paid_via": string,"reason": string,"reference": string,"refund_refused_at": string,"refund_requested_at": string,"refunded_at": string,"role": string,"split_id": string,"status": string
            }[]
                           },
"get_my_open_receipts":
{ Args: Record<PropertyKey, never>; Returns: {
              "claimed": boolean,"description": string,"event_id": string,"event_title": string,"payer_name": string,"receipt_id": string,"share_cents": number,"total_cents": number
            }[]
                           },
"get_my_phone":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"get_my_reports":
{ Args: { "p_event": string }; Returns: {
              "kind": string,"target_id": string
            }[]
                           },
"get_my_wallet":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_payment_instructions":
{ Args: { "p_obligation_id": string }; Returns: {
              "amount_cents": number,"currency": string,"event_title": string,"host_name": string,"payid": string,"provider": string,"reference": string
            }[]
                           },
"get_plan":
{ Args: { "p_event_id": string }; Returns: {
              "conflict": boolean,"created_by": string,"duration_minutes": number,"ends_at": string,"fixed_start": string,"id": string,"item_order": number,"starts_at": string,"title": string
            }[]
                           },
"get_poll_results":
{ Args: { "p_message_id": string }; Returns: {
              "closed": boolean,"label": string,"option_id": string,"voter_ids": (string)[],"votes": number
            }[]
                           },
"get_receipt":
{ Args: { "p_receipt_id": string }; Returns: Json
                           },
"get_recent_people":
{ Args: { "p_limit"?: number }; Returns: {
              "avatar_url": string,"events_together": number,"full_name": string,"last_together": string,"user_id": string
            }[]
                           },
"get_reliability":
{ Args: { "p_user_id": string }; Returns: {
              "attended": number,"counted": number,"open_debts": number
            }[]
                           },
"get_slot_summary":
{ Args: { "p_event_id": string }; Returns: {
              "answers": Json,"ends_at": string,"label": string,"maybe": number,"no": number,"rank": number,"slot_id": string,"starts_at": string,"yes": number
            }[]
                           },
"get_split":
{ Args: { "p_split_id": string }; Returns: {
              "confirmed": boolean,"description": string,"is_payer": boolean,"name": string,"obligation_id": string,"paid_via": string,"share_cents": number,"split_status": string,"status": string,"total_cents": number,"user_id": string
            }[]
                           },
"go_ahead_anyway":
{ Args: { "p_id": string }; Returns: undefined
                           },
"hide_person":
{ Args: { "p_user": string }; Returns: undefined
                           },
"invite_people":
{ Args: { "p_event_id": string,"p_user_ids": (string)[] }; Returns: Json
                           },
"join_collection":
{ Args: { "p_id": string }; Returns: string
                           },
"leave_collection":
{ Args: { "p_id": string }; Returns: string
                           },
"lock_event":
{ Args: { "p_event_id": string,"p_slot_id": string }; Returns: undefined
                           },
"lock_receipt":
{ Args: { "p_receipt_id": string }; Returns: string
                           },
"mark_action_executed":
{ Args: { "p_action_id": string }; Returns: undefined
                           },
"mark_booked":
{ Args: { "p_id": string }; Returns: undefined
                           },
"mark_chat_read":
{ Args: { "p_event_id": string }; Returns: undefined
                           },
"mark_email":
{ Args: { "p_error"?: string,"p_id": string }; Returns: undefined
                           },
"mark_notifications_read":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"mark_refunded":
{ Args: { "p_obligation_id": string }; Returns: undefined
                           },
"mute_host":
{ Args: { "p_host_id": string }; Returns: undefined
                           },
"pay_from_wallet":
{ Args: { "p_expected_cents": number,"p_obligation_id": string }; Returns: Json
                           },
"post_bot_message":
{ Args: { "p_data"?: Json,"p_event_id": string,"p_text": string }; Returns: string
                           },
"post_plan":
{ Args: { "p_event_id": string }; Returns: string
                           },
"process_collection_deadlines":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"process_nudges":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"process_pledge_deadlines":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"propose_action":
{ Args: { "p_event_id": string,"p_kind": string,"p_payload": Json,"p_ttl_seconds"?: number }; Returns: string
                           },
"record_attendance":
{ Args: { "p_absent": (string)[],"p_event_id": string }; Returns: undefined
                           },
"refuse_refund":
{ Args: { "p_obligation_id": string }; Returns: undefined
                           },
"release_pledges":
{ Args: { "p_event_id": string }; Returns: number
                           },
"remind_new_date":
{ Args: { "p_event_id": string,"p_user_ids": (string)[] }; Returns: number
                           },
"remind_unanswered":
{ Args: { "p_event_id": string }; Returns: number
                           },
"remove_circle_member":
{ Args: { "p_circle_id": string,"p_user_id": string }; Returns: undefined
                           },
"remove_guest":
{ Args: { "p_event_id": string,"p_user_id": string }; Returns: boolean
                           },
"remove_payid":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"remove_plan_item":
{ Args: { "p_item_id": string }; Returns: undefined
                           },
"remove_wallet_method":
{ Args: { "p_method_id": string }; Returns: undefined
                           },
"report_collection":
{ Args: { "p_code": string,"p_reason"?: string }; Returns: undefined
                           },
"report_item":
{ Args: { "p_event": string,"p_kind": string,"p_note"?: string,"p_target": string,"p_type": string }; Returns: undefined
                           },
"request_to_join":
{ Args: { "p_code": string }; Returns: Json
                           },
"reset_test_wallet":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"resolve_excuse":
{ Args: { "p_accept": boolean,"p_obligation_id": string }; Returns: undefined
                           },
"save_receipt_draft":
{ Args: { "p_description"?: string,"p_gst_included_cents"?: number,"p_items": Json,"p_merchant"?: string,"p_printed_subtotal_cents"?: number,"p_receipt_id": string,"p_source"?: string,"p_total_cents": number }; Returns: undefined
                           },
"send_receipt":
{ Args: { "p_receipt_id": string }; Returns: undefined
                           },
"set_agent_grant":
{ Args: { "p_capability": string,"p_enabled": boolean }; Returns: undefined
                           },
"set_availability":
{ Args: { "p_answers": Json,"p_event_id": string }; Returns: undefined
                           },
"set_collection_link":
{ Args: { "p_collection_id": string,"p_enabled"?: boolean,"p_new_code"?: boolean }; Returns: string
                           },
"set_default_method":
{ Args: { "p_method_id": string }; Returns: undefined
                           },
"set_email_reminders":
{ Args: { "p_on": boolean }; Returns: undefined
                           },
"set_event_block":
{ Args: { "p_blocked": boolean,"p_event": string,"p_place": string,"p_user": string }; Returns: undefined
                           },
"set_invite_limits":
{ Args: { "p_event_id": string,"p_expires_at": string,"p_max_uses": number,"p_requires_approval": boolean }; Returns: undefined
                           },
"set_payid":
{ Args: { "p_value": string }; Returns: string
                           },
"set_receipt_claims":
{ Args: { "p_item_ids": (string)[],"p_receipt_id": string,"p_units"?: Json }; Returns: undefined
                           },
"submit_excuse":
{ Args: { "p_excuse": string,"p_obligation_id": string }; Returns: undefined
                           },
"take_code_slot":
{ Args: { "p_email": string }; Returns: undefined
                           },
"test_cashout":
{ Args: { "p_cents": number,"p_method_id": string }; Returns: Json
                           },
"test_topup":
{ Args: { "p_cents": number,"p_method_id": string }; Returns: Json
                           },
"unhide_person":
{ Args: { "p_user": string }; Returns: undefined
                           },
"unlock_receipt":
{ Args: { "p_receipt_id": string }; Returns: undefined
                           },
"unmute_host":
{ Args: { "p_host_id": string }; Returns: undefined
                           },
"update_event":
{ Args: { "p_event": Json,"p_event_id": string,"p_link": Json,"p_release_pledges"?: boolean }; Returns: undefined
                           },
"vote_poll":
{ Args: { "p_message_id": string,"p_option_ids": (string)[] }; Returns: undefined
                           },
"waive_all":
{ Args: { "p_event_id": string }; Returns: number
                           },
"waive_obligation":
{ Args: { "p_obligation_id": string }; Returns: undefined
                           },
"withdraw_request":
{ Args: { "p_collection_id": string }; Returns: undefined
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
