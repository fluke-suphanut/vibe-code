export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      app_users: {
        Row: {
          all_sites: boolean
          code: string | null
          created_at: string
          email: string
          id: string
          is_active: boolean
          name_th: string
        }
        Insert: {
          all_sites?: boolean
          code?: string | null
          created_at?: string
          email: string
          id: string
          is_active?: boolean
          name_th: string
        }
        Update: {
          all_sites?: boolean
          code?: string | null
          created_at?: string
          email?: string
          id?: string
          is_active?: boolean
          name_th?: string
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          after: Json | null
          at: string
          before: Json | null
          entity: string
          entity_id: string | null
          id: number
          reason: string | null
          site_id: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          after?: Json | null
          at?: string
          before?: Json | null
          entity: string
          entity_id?: string | null
          id?: never
          reason?: string | null
          site_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          after?: Json | null
          at?: string
          before?: Json | null
          entity?: string
          entity_id?: string | null
          id?: never
          reason?: string | null
          site_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_log_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      command_log: {
        Row: {
          actor_id: string | null
          command: string
          completed_at: string | null
          created_at: string
          id: number
          idempotency_key: string
          request: Json | null
          result: Json | null
          site_id: string | null
        }
        Insert: {
          actor_id?: string | null
          command: string
          completed_at?: string | null
          created_at?: string
          id?: never
          idempotency_key: string
          request?: Json | null
          result?: Json | null
          site_id?: string | null
        }
        Update: {
          actor_id?: string | null
          command?: string
          completed_at?: string | null
          created_at?: string
          id?: never
          idempotency_key?: string
          request?: Json | null
          result?: Json | null
          site_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "command_log_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "command_log_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      item_units: {
        Row: {
          created_at: string
          id: string
          item_id: string
          to_base: number
          unit: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          item_id: string
          to_base: number
          unit: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          item_id?: string
          to_base?: number
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "item_units_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      items: {
        Row: {
          base_unit: Database["public"]["Enums"]["base_unit"]
          category: string
          code: string
          created_at: string
          id: string
          is_active: boolean
          lot_policy: Database["public"]["Enums"]["lot_policy"]
          name_th: string
          reorder_point_branch: number
          reorder_point_central: number
          shelf_life_days: number
          storage: Database["public"]["Enums"]["storage_type"]
          updated_at: string
        }
        Insert: {
          base_unit: Database["public"]["Enums"]["base_unit"]
          category: string
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          lot_policy: Database["public"]["Enums"]["lot_policy"]
          name_th: string
          reorder_point_branch?: number
          reorder_point_central?: number
          shelf_life_days: number
          storage: Database["public"]["Enums"]["storage_type"]
          updated_at?: string
        }
        Update: {
          base_unit?: Database["public"]["Enums"]["base_unit"]
          category?: string
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          lot_policy?: Database["public"]["Enums"]["lot_policy"]
          name_th?: string
          reorder_point_branch?: number
          reorder_point_central?: number
          shelf_life_days?: number
          storage?: Database["public"]["Enums"]["storage_type"]
          updated_at?: string
        }
        Relationships: []
      }
      locations: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
          name_th: string
          site_id: string
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          name_th: string
          site_id: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name_th?: string
          site_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "locations_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      lots: {
        Row: {
          code: string
          created_at: string
          expires_on: string
          id: string
          item_id: string
          location_id: string
          qty_on_hand: number
          qty_reserved: number
          received_at: string
          site_id: string
          source_id: string
          source_type: string
          unit_cost_thb: number
        }
        Insert: {
          code: string
          created_at?: string
          expires_on: string
          id?: string
          item_id: string
          location_id: string
          qty_on_hand?: number
          qty_reserved?: number
          received_at: string
          site_id: string
          source_id: string
          source_type: string
          unit_cost_thb: number
        }
        Update: {
          code?: string
          created_at?: string
          expires_on?: string
          id?: string
          item_id?: string
          location_id?: string
          qty_on_hand?: number
          qty_reserved?: number
          received_at?: string
          site_id?: string
          source_id?: string
          source_type?: string
          unit_cost_thb?: number
        }
        Relationships: [
          {
            foreignKeyName: "lots_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lots_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lots_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      sites: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
          is_pilot: boolean
          name_th: string
          timezone: string
          type: Database["public"]["Enums"]["site_type"]
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_pilot?: boolean
          name_th: string
          timezone?: string
          type: Database["public"]["Enums"]["site_type"]
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_pilot?: boolean
          name_th?: string
          timezone?: string
          type?: Database["public"]["Enums"]["site_type"]
        }
        Relationships: []
      }
      stock_movements: {
        Row: {
          actor_id: string | null
          created_at: string
          id: number
          item_id: string
          location_id: string
          lot_id: string
          movement_type: Database["public"]["Enums"]["movement_type"]
          note: string | null
          occurred_at: string
          qty: number
          reverses_id: number | null
          site_id: string
          source_id: string
          source_type: string
          system_actor: string | null
          unit_cost_thb: number
          value_thb: number | null
        }
        Insert: {
          actor_id?: string | null
          created_at?: string
          id?: never
          item_id: string
          location_id: string
          lot_id: string
          movement_type: Database["public"]["Enums"]["movement_type"]
          note?: string | null
          occurred_at: string
          qty: number
          reverses_id?: number | null
          site_id: string
          source_id: string
          source_type: string
          system_actor?: string | null
          unit_cost_thb: number
          value_thb?: number | null
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          id?: never
          item_id?: string
          location_id?: string
          lot_id?: string
          movement_type?: Database["public"]["Enums"]["movement_type"]
          note?: string | null
          occurred_at?: string
          qty?: number
          reverses_id?: number | null
          site_id?: string
          source_id?: string
          source_type?: string
          system_actor?: string | null
          unit_cost_thb?: number
          value_thb?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "lot_balances"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "stock_movements_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_reverses_id_fkey"
            columns: ["reverses_id"]
            isOneToOne: false
            referencedRelation: "stock_movement_history"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_reverses_id_fkey"
            columns: ["reverses_id"]
            isOneToOne: false
            referencedRelation: "stock_movements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_settings: {
        Row: {
          id: boolean
          near_expiry_days: number
          updated_at: string
        }
        Insert: {
          id?: boolean
          near_expiry_days?: number
          updated_at?: string
        }
        Update: {
          id?: boolean
          near_expiry_days?: number
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_sites: {
        Row: {
          site_id: string
          user_id: string
        }
        Insert: {
          site_id: string
          user_id: string
        }
        Update: {
          site_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_sites_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_sites_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      location_stock_balances: {
        Row: {
          available_qty: number | null
          base_unit: Database["public"]["Enums"]["base_unit"] | null
          category: string | null
          item_code: string | null
          item_id: string | null
          item_name_th: string | null
          location_code: string | null
          location_id: string | null
          location_name_th: string | null
          lot_count: number | null
          on_hand_qty: number | null
          reserved_qty: number | null
          site_code: string | null
          site_id: string | null
          usable_qty: number | null
          value_thb: number | null
        }
        Relationships: [
          {
            foreignKeyName: "lots_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lots_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lots_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      lot_balances: {
        Row: {
          available_qty: number | null
          base_unit: Database["public"]["Enums"]["base_unit"] | null
          category: string | null
          days_to_expiry: number | null
          expires_on: string | null
          expiry_status: string | null
          item_code: string | null
          item_id: string | null
          item_name_th: string | null
          last_movement_at: string | null
          location_code: string | null
          location_id: string | null
          location_name_th: string | null
          lot_code: string | null
          lot_id: string | null
          lot_policy: Database["public"]["Enums"]["lot_policy"] | null
          on_hand_qty: number | null
          qty_adjusted: number | null
          qty_received: number | null
          qty_restocked: number | null
          qty_transferred_in: number | null
          qty_transferred_out: number | null
          qty_used: number | null
          qty_wasted: number | null
          received_at: string | null
          reserved_qty: number | null
          site_code: string | null
          site_id: string | null
          site_name_th: string | null
          site_type: Database["public"]["Enums"]["site_type"] | null
          unit_cost_thb: number | null
          usable_qty: number | null
          value_thb: number | null
        }
        Relationships: [
          {
            foreignKeyName: "lots_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lots_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lots_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_balances: {
        Row: {
          available_qty: number | null
          base_unit: Database["public"]["Enums"]["base_unit"] | null
          category: string | null
          expired_qty: number | null
          item_code: string | null
          item_id: string | null
          item_name_th: string | null
          lot_count: number | null
          lot_policy: Database["public"]["Enums"]["lot_policy"] | null
          next_expires_on: string | null
          on_hand_qty: number | null
          qty_adjusted: number | null
          qty_received: number | null
          qty_restocked: number | null
          qty_transferred_in: number | null
          qty_transferred_out: number | null
          qty_used: number | null
          qty_wasted: number | null
          reorder_point: number | null
          reserved_qty: number | null
          site_code: string | null
          site_id: string | null
          site_name_th: string | null
          site_type: Database["public"]["Enums"]["site_type"] | null
          usable_qty: number | null
          value_thb: number | null
        }
        Relationships: [
          {
            foreignKeyName: "lots_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lots_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movement_history: {
        Row: {
          actor_id: string | null
          actor_name: string | null
          balance_after: number | null
          base_unit: Database["public"]["Enums"]["base_unit"] | null
          id: number | null
          item_id: string | null
          location_id: string | null
          lot_code: string | null
          lot_id: string | null
          movement_type: Database["public"]["Enums"]["movement_type"] | null
          note: string | null
          occurred_at: string | null
          qty: number | null
          reverses_id: number | null
          reverses_type: Database["public"]["Enums"]["movement_type"] | null
          site_id: string | null
          source_id: string | null
          source_type: string | null
          unit_cost_thb: number | null
          value_thb: number | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "lot_balances"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "stock_movements_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_reverses_id_fkey"
            columns: ["reverses_id"]
            isOneToOne: false
            referencedRelation: "stock_movement_history"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_reverses_id_fkey"
            columns: ["reverses_id"]
            isOneToOne: false
            referencedRelation: "stock_movements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      adjust_stock: {
        Args: {
          p_idempotency_key: string
          p_lot_id: string
          p_qty: number
          p_reason: string
        }
        Returns: Json
      }
      create_item: {
        Args: {
          p_base_unit: Database["public"]["Enums"]["base_unit"]
          p_category: string
          p_code: string
          p_lot_policy: Database["public"]["Enums"]["lot_policy"]
          p_name_th: string
          p_reorder_point_branch: number
          p_reorder_point_central: number
          p_shelf_life_days: number
          p_storage: Database["public"]["Enums"]["storage_type"]
        }
        Returns: string
      }
      delete_item_unit: {
        Args: { p_item_id: string; p_reason?: string; p_unit: string }
        Returns: undefined
      }
      post_opening_balance: {
        Args: {
          p_expires_on: string
          p_idempotency_key: string
          p_item_id: string
          p_location_id: string
          p_lot_code: string
          p_qty: number
          p_received_at: string
          p_unit_cost_thb: number
        }
        Returns: Json
      }
      save_item_unit: {
        Args: {
          p_item_id: string
          p_reason?: string
          p_to_base: number
          p_unit: string
        }
        Returns: string
      }
      to_base: {
        Args: { p_item_id: string; p_qty: number; p_unit: string }
        Returns: number
      }
      update_item: {
        Args: {
          p_category: string
          p_is_active: boolean
          p_item_id: string
          p_lot_policy: Database["public"]["Enums"]["lot_policy"]
          p_name_th: string
          p_reason?: string
          p_reorder_point_branch: number
          p_reorder_point_central: number
          p_shelf_life_days: number
          p_storage: Database["public"]["Enums"]["storage_type"]
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role:
        | "admin"
        | "purchasing_manager"
        | "approver"
        | "warehouse_staff"
        | "branch_manager"
        | "branch_staff"
        | "executive"
      base_unit: "g" | "ml" | "pc"
      lot_policy: "FEFO" | "FIFO"
      movement_type:
        | "opening_balance"
        | "receipt"
        | "transfer_out"
        | "transfer_in"
        | "sale"
        | "waste"
        | "restock_inspected"
        | "count_adjustment"
        | "adjustment"
        | "reversal"
      site_type: "central" | "branch"
      storage_type: "cold" | "frozen" | "dry"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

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
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: [
        "admin",
        "purchasing_manager",
        "approver",
        "warehouse_staff",
        "branch_manager",
        "branch_staff",
        "executive",
      ],
      base_unit: ["g", "ml", "pc"],
      lot_policy: ["FEFO", "FIFO"],
      movement_type: [
        "opening_balance",
        "receipt",
        "transfer_out",
        "transfer_in",
        "sale",
        "waste",
        "restock_inspected",
        "count_adjustment",
        "adjustment",
        "reversal",
      ],
      site_type: ["central", "branch"],
      storage_type: ["cold", "frozen", "dry"],
    },
  },
} as const

