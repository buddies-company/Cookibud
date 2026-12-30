import { useEffect, useState, useRef } from "react";
import { Heading, Card, Button, Modal, Input, Pill, StackedList } from "@soilhat/react-components";
import { callApi } from "../../services/api";

interface FridgeItem {
  id?: string;
  name: string;
  expiration_date?: string;
  open_date?: string;
  added_date?: string;
  used: boolean;
}

interface Fridge {
  items: FridgeItem[];
}

export default function FridgePage() {
  const [fridge, setFridge] = useState<Fridge>({ items: [] });
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<FridgeItem | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<FridgeItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [sheetUrl, setSheetUrl] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [formData, setFormData] = useState<FridgeItem>({
    name: "",
    expiration_date: undefined,
    open_date: undefined,
    used: false,
  });

  useEffect(() => {
    loadSortedFridge();
  }, []);

  const loadSortedFridge = async (direction: "asc" | "desc" = sortDir) => {
    try {
      setSortDir(direction);
      setSearchQuery(""); 
      setIsSearching(false);
      const res = await callApi<{ items: FridgeItem[] }>(`/fridge/sorted?sort_dir=${direction}`);
      setFridge({ items: res.data?.items || [] });
    } catch (err) {
      console.error("Failed to load sorted fridge", err);
    }
  };

  const handleSearch = (query: string) => {
    setSearchQuery(query);

    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }

    if (!query.trim()) {
      setIsSearching(false);
      setSearchResults([]);
      return;
    }

    setIsSearching(true);

    searchTimeoutRef.current = setTimeout(async () => {
      try {
        const res = await callApi<{ items: FridgeItem[] }>(`/fridge/search?query=${encodeURIComponent(query)}`);
        setSearchResults(res.data?.items || []);
      } catch (err) {
        console.error("Failed to search fridge", err);
        setSearchResults([]);
      } finally {
        setIsSearching(false);
      }
    }, 400);
  };

  const openModal = (item?: FridgeItem) => {
    if (item) {
      setEditingItem(item);
      setFormData(item);
    } else {
      setEditingItem(null);
      setFormData({ name: "", expiration_date: undefined, open_date: undefined, used: false });
    }
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingItem(null);
  };

  const handleAddOrUpdateItem = async () => {
    if (!formData.name.trim()) return;
    try {
      if (editingItem?.id) {
        await callApi(`/fridge/items/${editingItem.id}`, "PUT", undefined, formData);
      } else {
        await callApi("/fridge/items", "POST", undefined, formData);
      }
      await loadSortedFridge();
      closeModal();
    } catch (err) {
      console.error("Failed to sync item", err);
    }
  };

  const handleMarkAsUsed = async (itemId: string) => {
    try {
      await callApi(`/fridge/items/${itemId}/mark-used`, "PATCH");
      await loadSortedFridge();
    } catch (err) {
      console.error("Failed to update status", err);
    }
  };

  const handleExportToSheets = async () => {
    setIsExporting(true);
    try {
      const res = await callApi<{ spreadsheet_url: string }>(
        "/fridge/export-to-sheets",
        "POST"
      );
      setSheetUrl(res.data?.spreadsheet_url || null);
      if (res.data?.spreadsheet_url) {
        window.alert(`Export complete! Open sheet: ${res.data.spreadsheet_url}`);
      }
    } catch (err) {
      console.error("Failed to export to Google Sheets", err);
      window.alert("Unable to export to Google Sheets. Check console for details.");
    } finally {
      setIsExporting(false);
    }
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return "No date set";
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const isExpired = (dateString?: string) => {
    if (!dateString) return false;
    return new Date(dateString) < new Date();
  };

  const nonUsedItems = fridge.items.filter((item) => !item.used);
  const displayItems = (searchQuery.trim()) ? searchResults : nonUsedItems;

  return (
    <div className="space-y-8 pb-20">
      <div className="flex flex-col gap-4">
        <Heading title="🧊 Fridge & Pantry" meta={[{key: "1", value: "Manage your ingredients and track expiration dates"}]} />
        
        <Input
          placeholder="Search ingredients..."
          value={searchQuery}
          onChange={(e) => handleSearch(e.target.value)}
        />
        
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Button onClick={() => openModal()} color_name="primary" className="font-bold shadow-lg shadow-primary/20">
              + Add Ingredient
            </Button>
            <Button
              onClick={handleExportToSheets}
              variant="border"
              color_name="secondary"
              disabled={isExporting}
            >
              {isExporting ? "Exporting..." : "Export to Sheets"}
            </Button>
          </div>

          {!searchQuery && (
            <div className="flex bg-surface-panel dark:bg-surface-panel-dark p-1 rounded-xl border border-border dark:border-border-dark">
              <button 
                onClick={() => loadSortedFridge("asc")}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${sortDir === "asc" ? "bg-primary text-white" : "text-text-secondary"}`}
              >
                Earliest First
              </button>
              <button 
                onClick={() => loadSortedFridge("desc")}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${sortDir === "desc" ? "bg-primary text-white" : "text-text-secondary"}`}
              >
                Latest First
              </button>
            </div>
          )}
        </div>
        {sheetUrl && (
          <div className="rounded-xl border border-border bg-surface-panel p-4 text-sm text-text-primary dark:border-border-dark dark:bg-surface-panel-dark">
            Export ready: <a href={sheetUrl} target="_blank" rel="noreferrer" className="text-primary underline">Open Google Sheet</a>
          </div>
        )}
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between border-b border-border dark:border-border-dark pb-2">
          <h3 className="text-xl font-black tracking-tight text-text-primary dark:text-text-primary-dark">
            {isSearching ? "Searching..." : `In Stock (${displayItems.length})`}
          </h3>
        </div>

        <StackedList 
          emptyMessage={searchQuery ? "No ingredients match your search." : "Your fridge is empty. Time to go shopping!"} 
          onEmptyClick={() => openModal()}
        >
          {displayItems.map((item) => {
            const expired = isExpired(item.expiration_date);
            return (
              <Card 
                key={item.id} 
                className={`transition-all hover:scale-[1.01] ${expired ? 'ring-2 ring-danger/30 bg-danger/5' : ''}`}
              >
                <Card.Header title={item.name}>
                  {expired ? (
                    <Pill label="Expired" variant="danger" />
                  ) : item.open_date ? (
                    <Pill label="Opened" variant="warning" />
                  ) : (
                    <Pill label="Fresh" variant="success" />
                  )}
                </Card.Header>
                
                <div className="px-4 py-2 space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span className="text-text-secondary opacity-70 font-medium">Expires:</span>
                    <span className={`font-bold ${expired ? 'text-danger' : 'text-text-primary dark:text-text-primary-dark'}`}>
                      {formatDate(item.expiration_date)}
                    </span>
                  </div>
                  {item.open_date && (
                    <div className="flex justify-between">
                      <span className="text-text-secondary opacity-70 font-medium">Opened:</span>
                      <span className="text-text-primary dark:text-text-primary-dark">{formatDate(item.open_date)}</span>
                    </div>
                  )}
                </div>

                <Card.Footer className="flex gap-2">
                  <Button onClick={() => openModal(item)} size="small" variant="border" className="flex-1">
                    Edit
                  </Button>
                  <Button onClick={() => handleMarkAsUsed(item.id!)} size="small" className="flex-1">
                    Mark Used
                  </Button>
                </Card.Footer>
              </Card>
            );
          })}
        </StackedList>
      </div>

      <Modal open={modalOpen} onClose={closeModal}>
        <div className="p-2">
          <Heading 
            title={editingItem ? "Edit Ingredient" : "Add to Fridge"} 
            meta={[{key: "1", value: "Keep track of your pantry items to reduce waste"}]}
          />
          
          <div className="space-y-4 mt-6">
            <Input
              label="Ingredient Name"
              placeholder="e.g. Greek Yogurt, Spinach..."
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            />
            
            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Expiration Date"
                type="date"
                value={formData.expiration_date ? formData.expiration_date.split("T")[0] : ""}
                onChange={(e) => setFormData({ ...formData, expiration_date: e.target.value ? new Date(e.target.value).toISOString() : undefined })}
              />
              <Input
                label="Date Opened"
                type="date"
                value={formData.open_date ? formData.open_date.split("T")[0] : ""}
                onChange={(e) => setFormData({ ...formData, open_date: e.target.value ? new Date(e.target.value).toISOString() : undefined })}
              />
            </div>
          </div>

          <Modal.Footer>
            <Button onClick={handleAddOrUpdateItem} className="px-8 font-bold">
              {editingItem ? "Update Item" : "Add to Fridge"}
            </Button>
            <Button onClick={closeModal} variant="ghost" color_name="secondary">
              Cancel
            </Button>
          </Modal.Footer>
        </div>
      </Modal>
    </div>
  );
}